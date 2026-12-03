import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';

import { NotificationType, OrderStatus, PaymentProvider, PaymentStatus } from '@prisma/client';
import { CartService, type CartActor } from '@modules/cart/cart.service';
import { SettingsService } from '@modules/settings/settings.service';
import { PromotionsService } from '@modules/promotions/promotions.service';
import { UsersService } from '@modules/users/users.service';
import { AuthService } from '@modules/auth/auth.service';
import { PaystackClient } from '@modules/payments/paystack.client';
import { NotificationsService } from '@modules/notifications/notifications.service';
import { canManageOrders, canRecordRefund } from '@shared/permissions/roles';
import type { CreateOrderDto } from './dto/create-order.dto';
import type { GuestCheckoutDto } from './dto/guest-checkout.dto';
import type { RecordRefundDto } from './dto/record-refund.dto';
import type { OrderEntity } from './entities/order.entity';
import { OrdersRepository } from './repositories/orders.repository';
import type { PaginatedResult, PaginationQuery } from '@shared/types/pagination.types';
import { normalizePaginationQuery } from '@shared/utils/pagination.util';
import { canCancelStatus, canCustomerCancel, canTransition } from './order-state';
import { promoDiscount } from './order-totals';
import type { AuthTokens } from '@modules/auth/auth.service';

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);

  constructor(
    private readonly ordersRepository: OrdersRepository,
    private readonly cartService: CartService,
    private readonly settingsService: SettingsService,
    private readonly promotionsService: PromotionsService,
    private readonly usersService: UsersService,
    private readonly authService: AuthService,
    private readonly paystack: PaystackClient,
    private readonly notifications: NotificationsService,
  ) {}

  async checkout(userId: string, dto: CreateOrderDto, actor?: CartActor): Promise<OrderEntity> {
    const { cart } = await this.cartService.getCart(actor ?? { userId });
    if (cart.items.length === 0) {
      throw new BadRequestException('Cart is empty');
    }

    const settings = await this.settingsService.get();
    const promo = await this.promotionsService.findApprovedByCode(dto.promoCode);
    const subtotal = cart.items.reduce((sum, item) => sum + item.variant.price * item.quantity, 0);
    const discountAmount = promo ? promoDiscount(subtotal, promo) : 0;

    const order = await this.ordersRepository.createFromCart({
      userId,
      actorUserId: userId,
      shippingName: dto.shippingName,
      shippingAddress: dto.shippingAddress,
      shippingCity: dto.shippingCity,
      shippingPhone: dto.shippingPhone,
      cartId: cart.id,
      promoCode: promo?.code ?? null,
      deliveryFee: settings.deliveryFee,
      taxPercent: settings.taxPercent,
      vatPercent: settings.vatPercent,
      discountAmount,
      items: cart.items.map((item) => ({
        productId: item.productId,
        variantId: item.variantId,
        quantity: item.quantity,
      })),
    });
    this.logger.log(`Order created with id ${order.id} for user ${userId} (unpaid)`);
    await this.notifications.notify({
      userId,
      type: NotificationType.ORDER_PLACED,
      title: 'Order placed',
      body: `Your order is ready for payment. Subtotal GHS ${order.subtotal.toFixed(2)}, tax GHS ${order.taxAmount.toFixed(2)}, VAT GHS ${order.vatAmount.toFixed(2)}, total GHS ${order.totalAmount.toFixed(2)}.`,
      href: `/orders/${order.id}`,
      orderId: order.id,
    });
    return order;
  }

  async guestCheckout(
    dto: GuestCheckoutDto,
    guestToken?: string,
  ): Promise<AuthTokens & { order: OrderEntity }> {
    const user = await this.usersService.findOrCreateGuest({
      email: dto.email,
      firstName: dto.firstName,
      lastName: dto.lastName,
      password: dto.password,
    });
    const order = await this.checkout(user.id, dto, { userId: user.id, guestToken });
    return { ...this.authService.issueSession(user), order };
  }

  async findAllForUser(
    userId: string,
    role: string,
    rawQuery: Partial<PaginationQuery>,
  ): Promise<PaginatedResult<OrderEntity>> {
    const query = normalizePaginationQuery(rawQuery);
    const where = canManageOrders(role) ? undefined : { userId };
    return this.ordersRepository.findMany(query, where);
  }

  async findOne(id: string, userId: string, role: string): Promise<OrderEntity> {
    const order = await this.ordersRepository.findById(id);
    if (!order) throw new NotFoundException('Order not found');

    if (!canManageOrders(role) && order.userId !== userId) {
      throw new ForbiddenException('You can only view your own orders');
    }

    return order;
  }

  async updateStatus(
    id: string,
    status: OrderStatus,
    actor: { id: string; role: string },
  ): Promise<OrderEntity> {
    const existing = await this.ordersRepository.findById(id);
    if (!existing) throw new NotFoundException('Order not found');

    if (status === OrderStatus.CANCELLED) {
      return this.cancel(id, actor);
    }

    if (!canTransition(existing.status, status)) {
      throw new BadRequestException(`Cannot change order from ${existing.status} to ${status}`);
    }

    const order = await this.ordersRepository.updateStatus({
      id,
      status,
      fromStatus: existing.status,
      actorUserId: actor.id,
    });
    this.logger.log(`Order ${id} status updated to ${status}`);
    await this.notifications.notify({
      userId: order.userId,
      type: NotificationType.ORDER_STATUS,
      title: 'Order update',
      body: `Your order is now ${status.toLowerCase()}.`,
      href: `/orders/${order.id}`,
      orderId: order.id,
    });
    return order;
  }

  async cancel(id: string, actor: { id: string; role: string }): Promise<OrderEntity> {
    const existing = await this.ordersRepository.findById(id);
    if (!existing) throw new NotFoundException('Order not found');

    const isOwner = existing.userId === actor.id;
    const staff = canManageOrders(actor.role);

    if (!staff && !isOwner) {
      throw new ForbiddenException('You can only cancel your own orders');
    }

    if (!staff && !canCustomerCancel(existing.status, existing.paymentStatus)) {
      throw new ForbiddenException('This order can no longer be cancelled');
    }

    if (staff && !canCancelStatus(existing.status)) {
      throw new BadRequestException(`Cannot cancel an order in ${existing.status} status`);
    }

    const order = await this.ordersRepository.cancelAndRestoreStock({
      id,
      fromStatus: existing.status,
      actorUserId: actor.id,
    });
    this.logger.log(`Order ${id} cancelled`);
    await this.notifications.notify({
      userId: order.userId,
      type: NotificationType.ORDER_STATUS,
      title: 'Order cancelled',
      body: 'Your order was cancelled. Any held stock was released.',
      href: `/orders/${order.id}`,
      orderId: order.id,
    });
    return order;
  }

  async recordRefund(
    id: string,
    actor: { id: string; role: string },
    dto: RecordRefundDto,
  ): Promise<OrderEntity> {
    if (!canRecordRefund(actor.role)) {
      throw new ForbiddenException('Insufficient permissions');
    }

    const existing = await this.ordersRepository.findById(id);
    if (!existing) throw new NotFoundException('Order not found');

    if (existing.paymentStatus === PaymentStatus.UNPAID) {
      throw new BadRequestException('No payment to refund. Cancel the unpaid order instead.');
    }
    if (existing.paymentStatus === PaymentStatus.REFUNDED) {
      return existing;
    }

    const paystackAttempt = (existing.payments ?? []).find(
      (payment) => payment.provider === PaymentProvider.PAYSTACK && payment.status === 'SUCCESS',
    );
    if (paystackAttempt) {
      await this.paystack.refund(paystackAttempt.reference);
    }

    const order = await this.ordersRepository.recordRefundAndRestoreStock({
      id,
      actorUserId: actor.id,
      note: dto.note,
    });
    this.logger.log(`Refund recorded for order ${id}`);
    await this.notifications.notify({
      userId: order.userId,
      type: NotificationType.REFUND,
      title: 'Refund recorded',
      body: `A refund was recorded for your order (total GHS ${order.totalAmount.toFixed(2)}).`,
      href: `/orders/${order.id}`,
      orderId: order.id,
    });
    return order;
  }
}
