import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import {
  NotificationType,
  OrderEventType,
  OrderStatus,
  PaymentAttemptStatus,
  PaymentProvider,
  PaymentStatus,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '@database/prisma/prisma.service';
import { canManageOrders } from '@shared/permissions/roles';
import { toMoneyDecimal } from '@shared/utils/money.util';
import { OrdersRepository } from '@modules/orders/repositories/orders.repository';
import { OrderEntity } from '@modules/orders/entities/order.entity';
import { canTransition } from '@modules/orders/order-state';
import { NotificationsService } from '@modules/notifications/notifications.service';
import { MailerService } from '@modules/mailer/mailer.service';
import { PaystackClient } from './paystack.client';

type Actor = { id: string; role: string; email: string };

const orderWithPayments = {
  items: {
    include: {
      product: { include: { category: true } },
      variant: true,
    },
    orderBy: { id: 'asc' as const },
  },
  events: { orderBy: { createdAt: 'asc' as const } },
  payments: { orderBy: { createdAt: 'desc' as const } },
} satisfies Prisma.OrderInclude;

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly ordersRepository: OrdersRepository,
    private readonly paystack: PaystackClient,
    private readonly config: ConfigService,
    private readonly notifications: NotificationsService,
    private readonly mailer: MailerService,
  ) {}

  async initialize(
    orderId: string,
    actor: Actor,
  ): Promise<{
    reference: string;
    authorizationUrl: string;
    accessCode: string;
    order: OrderEntity;
  }> {
    const order = await this.requirePayableOrder(orderId, actor);
    const customer = await this.prisma.user.findUnique({ where: { id: order.userId } });
    if (!customer) throw new NotFoundException('Customer not found');

    const currency = this.config.get<string>('paystack.currency', 'GHS');
    const frontendUrl = this.config.get<string>('paystack.frontendUrl', 'http://localhost:8080');
    const amountMinor = Math.round(order.totalAmount * 100);
    const reference = `mk-${order.id.slice(-10)}-${randomBytes(6).toString('hex')}`;

    const initialized = await this.paystack.initialize({
      email: customer.email,
      amountMinor,
      currency,
      reference,
      callbackUrl: `${frontendUrl.replace(/\/$/, '')}/orders/${order.id}`,
    });

    await this.prisma.paymentAttempt.create({
      data: {
        orderId: order.id,
        provider: PaymentProvider.PAYSTACK,
        reference: initialized.reference,
        accessCode: initialized.accessCode,
        authorizationUrl: initialized.authorizationUrl,
        amount: toMoneyDecimal(order.totalAmount),
        amountMinor,
        currency,
        status: PaymentAttemptStatus.PENDING,
      },
    });

    await this.prisma.orderEvent.create({
      data: {
        orderId: order.id,
        type: OrderEventType.PAYMENT_INITIALIZED,
        fromStatus: order.status,
        toStatus: order.status,
        note: 'Paystack checkout started. Payment is not confirmed yet.',
        actorUserId: actor.id,
      },
    });

    this.logger.log(`Paystack initialize for order ${order.id} ref ${initialized.reference}`);
    const refreshed = await this.ordersRepository.findById(order.id);
    if (!refreshed) throw new NotFoundException('Order not found');

    return {
      reference: initialized.reference,
      authorizationUrl: initialized.authorizationUrl,
      accessCode: initialized.accessCode,
      order: refreshed,
    };
  }

  async verify(reference: string, actor: Actor): Promise<OrderEntity> {
    const attempt = await this.prisma.paymentAttempt.findUnique({ where: { reference } });
    if (!attempt) throw new NotFoundException('Payment attempt not found');

    await this.requirePayableOrder(attempt.orderId, actor, { allowPaid: true });

    const verified = await this.paystack.verify(reference);
    return this.applyProviderResult(attempt.reference, verified);
  }

  async handleWebhook(
    rawBody: Buffer | undefined,
    signature: string | undefined,
  ): Promise<{ received: true }> {
    if (!this.isValidSignature(rawBody, signature)) {
      throw new UnauthorizedException('Invalid Paystack signature');
    }

    const event = JSON.parse(rawBody!.toString('utf8')) as {
      event?: string;
      data?: {
        reference?: string;
        status?: string;
        amount?: number;
        currency?: string;
        id?: number | string;
        channel?: string;
      };
    };

    const reference = event.data?.reference;
    if (!reference) {
      return { received: true };
    }

    const attempt = await this.prisma.paymentAttempt.findUnique({ where: { reference } });
    if (!attempt) {
      this.logger.warn(`Paystack webhook for unknown reference ${reference}`);
      return { received: true };
    }

    if (event.event === 'charge.success' || event.data?.status === 'success') {
      await this.applyProviderResult(reference, {
        reference,
        status: 'success',
        amount: Number(event.data?.amount ?? 0),
        currency: event.data?.currency ?? attempt.currency,
        id: event.data?.id == null ? null : String(event.data.id),
        channel: event.data?.channel ?? null,
      });
    }

    return { received: true };
  }

  private async applyProviderResult(
    reference: string,
    result: {
      reference: string;
      status: string;
      amount: number;
      currency: string;
      id: string | null;
      channel: string | null;
    },
  ): Promise<OrderEntity> {
    const outcome = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM payment_attempts WHERE reference = ${reference} FOR UPDATE`;
      const attempt = await tx.paymentAttempt.findUnique({ where: { reference } });
      if (!attempt) throw new NotFoundException('Payment attempt not found');

      await tx.$queryRaw`SELECT id FROM orders WHERE id = ${attempt.orderId} FOR UPDATE`;
      const existing = await tx.order.findUnique({ where: { id: attempt.orderId } });
      if (!existing) throw new NotFoundException('Order not found');

      if (
        existing.paymentStatus === PaymentStatus.PAID ||
        attempt.status === PaymentAttemptStatus.SUCCESS
      ) {
        const paid = await tx.order.findUniqueOrThrow({
          where: { id: existing.id },
          include: orderWithPayments,
        });
        return { order: paid, newlyPaid: false as const };
      }

      const success =
        result.status === 'success' &&
        result.amount === attempt.amountMinor &&
        result.currency.toUpperCase() === attempt.currency.toUpperCase();

      if (!success) {
        await tx.paymentAttempt.update({
          where: { id: attempt.id },
          data: {
            status: PaymentAttemptStatus.FAILED,
            failureReason: `Paystack status ${result.status}`,
            channel: result.channel,
            providerTransactionId: result.id,
          },
        });
        await tx.orderEvent.create({
          data: {
            orderId: existing.id,
            type: OrderEventType.PAYMENT_FAILED,
            fromStatus: existing.status,
            toStatus: existing.status,
            note: 'Paystack did not confirm this payment. The order remains unpaid.',
          },
        });
        const unpaid = await tx.order.findUniqueOrThrow({
          where: { id: existing.id },
          include: orderWithPayments,
        });
        return { order: unpaid, newlyPaid: false as const };
      }

      const confirm = canTransition(existing.status, OrderStatus.CONFIRMED);
      const nextStatus = confirm ? OrderStatus.CONFIRMED : existing.status;

      await tx.paymentAttempt.update({
        where: { id: attempt.id },
        data: {
          status: PaymentAttemptStatus.SUCCESS,
          channel: result.channel,
          providerTransactionId: result.id,
          paidAt: new Date(),
          failureReason: null,
        },
      });

      const paid = await tx.order.update({
        where: { id: existing.id },
        data: {
          paymentStatus: PaymentStatus.PAID,
          status: nextStatus,
          events: {
            create: {
              type: OrderEventType.PAYMENT_SUCCEEDED,
              fromStatus: existing.status,
              toStatus: nextStatus,
              note: 'Paystack verified the payment. Held stock was confirmed, not deducted again.',
            },
          },
        },
        include: orderWithPayments,
      });
      return { order: paid, newlyPaid: true as const };
    });

    this.logger.log(
      `Payment ${reference} applied for order ${outcome.order.id} (${outcome.order.paymentStatus})`,
    );
    const entity = new OrderEntity(outcome.order);

    if (outcome.newlyPaid) {
      await this.notifications.notify({
        userId: entity.userId,
        type: NotificationType.PAYMENT,
        title: 'Payment received',
        body: `Payment confirmed. Tax GHS ${entity.taxAmount.toFixed(2)}, VAT GHS ${entity.vatAmount.toFixed(2)}, total GHS ${entity.totalAmount.toFixed(2)}. Track status anytime in order history.`,
        href: `/orders/${entity.id}`,
        orderId: entity.id,
      });
      await this.sendPaidReceiptEmail(entity);
    }

    return entity;
  }

  private async sendPaidReceiptEmail(order: OrderEntity): Promise<void> {
    const customer = await this.prisma.user.findUnique({
      where: { id: order.userId },
      select: { email: true },
    });
    if (!customer?.email) {
      this.logger.warn(`No customer email for receipt on order ${order.id}`);
      return;
    }

    const frontendUrl = this.config.get<string>('paystack.frontendUrl', 'http://localhost:8080');
    const currency = this.config.get<string>('paystack.currency', 'GHS');

    try {
      await this.mailer.sendOrderReceipt(customer.email, {
        orderId: order.id,
        customerName: order.shippingName,
        currency,
        subtotal: order.subtotal,
        deliveryFee: order.deliveryFee,
        taxAmount: order.taxAmount,
        vatAmount: order.vatAmount,
        discountAmount: order.discountAmount,
        totalAmount: order.totalAmount,
        paidAt: new Date(),
        orderUrl: `${frontendUrl.replace(/\/$/, '')}/orders/${order.id}`,
        items: order.items.map((item) => ({
          name: item.product.name,
          detail: [item.color, item.size].filter(Boolean).join(' / '),
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          lineTotal: Number((item.unitPrice * item.quantity).toFixed(2)),
        })),
      });
    } catch (error) {
      this.logger.error(
        `Receipt email failed for order ${order.id}`,
        error instanceof Error ? error.stack : undefined,
      );
    }
  }

  private async requirePayableOrder(
    orderId: string,
    actor: Actor,
    options?: { allowPaid?: boolean },
  ): Promise<OrderEntity> {
    const order = await this.ordersRepository.findById(orderId);
    if (!order) throw new NotFoundException('Order not found');

    const staff = canManageOrders(actor.role);
    if (!staff && order.userId !== actor.id) {
      throw new ForbiddenException('You can only pay for your own orders');
    }

    if (order.status === OrderStatus.CANCELLED) {
      throw new BadRequestException('A cancelled order cannot be paid');
    }
    if (order.paymentStatus === PaymentStatus.REFUNDED) {
      throw new BadRequestException('This order has a recorded refund');
    }
    if (!options?.allowPaid && order.paymentStatus === PaymentStatus.PAID) {
      throw new BadRequestException('This order is already paid');
    }

    return order;
  }

  private isValidSignature(rawBody: Buffer | undefined, signature: string | undefined): boolean {
    const secret = this.config.get<string>('paystack.secretKey', '');
    if (!rawBody || !signature || !secret) return false;

    const expected = createHmac('sha512', secret).update(rawBody).digest('hex');
    const provided = Buffer.from(signature.trim().toLowerCase(), 'utf8');
    const computed = Buffer.from(expected, 'utf8');
    if (provided.length !== computed.length) return false;
    return timingSafeEqual(provided, computed);
  }
}
