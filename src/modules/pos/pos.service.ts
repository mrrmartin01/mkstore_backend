import { BadRequestException, ConflictException, Injectable, Logger } from '@nestjs/common';
import {
  OrderChannel,
  OrderEventType,
  OrderStatus,
  PaymentAttemptStatus,
  PaymentProvider,
  PaymentStatus,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '@database/prisma/prisma.service';
import { toMoneyDecimal, toMoneyNumber } from '@shared/utils/money.util';
import { OrderEntity } from '@modules/orders/entities/order.entity';
import { SettingsService } from '@modules/settings/settings.service';
import { PromotionsService } from '@modules/promotions/promotions.service';
import { computeOrderTotals, promoDiscount } from '@modules/orders/order-totals';
import type { CreatePosSaleDto } from './dto/create-pos-sale.dto';

const orderInclude = {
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

const POS_METHODS = new Set<PaymentProvider>([PaymentProvider.CASH, PaymentProvider.CARD]);

export type PosCatalogueItem = {
  id: string;
  productId: string;
  name: string;
  sku: string;
  color: string | null;
  size: string | null;
  price: number;
  stock: number;
  imageUrl: string | null;
};

@Injectable()
export class PosService {
  private readonly logger = new Logger(PosService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly settingsService: SettingsService,
    private readonly promotionsService: PromotionsService,
  ) {}

  async catalogue(): Promise<PosCatalogueItem[]> {
    const variants = await this.prisma.productVariant.findMany({
      where: { isActive: true, product: { isActive: true } },
      include: { product: true },
      orderBy: [{ product: { name: 'asc' } }, { sku: 'asc' }],
    });
    return variants.map((variant) => ({
      id: variant.id,
      productId: variant.productId,
      name: variant.product.name,
      sku: variant.sku,
      color: variant.color,
      size: variant.size,
      price: toMoneyNumber(variant.price),
      stock: variant.stock,
      imageUrl: variant.imageUrl ?? variant.product.imageUrl,
    }));
  }

  async createSale(cashier: { id: string }, dto: CreatePosSaleDto): Promise<OrderEntity> {
    if (!POS_METHODS.has(dto.paymentMethod)) {
      throw new BadRequestException('In-store sales accept cash or card records only');
    }

    if (dto.clientSaleId) {
      const existing = await this.prisma.order.findUnique({
        where: { clientSaleId: dto.clientSaleId },
        include: orderInclude,
      });
      if (existing) {
        return new OrderEntity(existing);
      }
    }

    const settings = await this.settingsService.get();
    const promo = await this.promotionsService.findApprovedByCode(dto.promoCode);

    try {
      const order = await this.prisma.$transaction(async (tx) => {
        if (dto.clientSaleId) {
          const replay = await tx.order.findUnique({
            where: { clientSaleId: dto.clientSaleId },
            include: orderInclude,
          });
          if (replay) return replay;
        }

        const pricedItems: Array<{
          productId: string;
          variantId: string;
          quantity: number;
          unitPrice: Prisma.Decimal;
          color: string | null;
          size: string | null;
        }> = [];

        for (const item of dto.items) {
          const rows = await tx.$queryRaw<
            Array<{
              id: string;
              product_id: string;
              stock: number | bigint | string;
              price: Prisma.Decimal;
              color: string | null;
              size: string | null;
              is_active: boolean;
              product_active: boolean;
            }>
          >(Prisma.sql`
            SELECT v.id, v.product_id, v.stock, v.price, v.color, v.size, v.is_active,
                   p.is_active AS product_active
            FROM product_variants v
            INNER JOIN products p ON p.id = v.product_id
            WHERE v.id = ${item.variantId}
            FOR UPDATE OF v
          `);
          const variant = rows[0];
          if (
            !variant ||
            !variant.is_active ||
            !variant.product_active ||
            Number(variant.stock) < item.quantity
          ) {
            throw new ConflictException('One or more variants are out of stock');
          }

          const sold = await tx.productVariant.updateMany({
            where: { id: item.variantId, stock: { gte: item.quantity } },
            data: { stock: { decrement: item.quantity } },
          });
          if (sold.count !== 1) {
            throw new ConflictException('One or more variants are out of stock');
          }

          pricedItems.push({
            productId: variant.product_id,
            variantId: variant.id,
            quantity: item.quantity,
            unitPrice: toMoneyDecimal(variant.price),
            color: variant.color,
            size: variant.size,
          });
        }

        const subtotal = pricedItems.reduce(
          (sum, item) => sum + toMoneyNumber(item.unitPrice) * item.quantity,
          0,
        );
        const totals = computeOrderTotals({
          subtotal,
          discountAmount: promo ? promoDiscount(subtotal, promo) : 0,
          deliveryFee: 0,
          taxPercent: settings.taxPercent,
          vatPercent: settings.vatPercent,
        });
        const amountMinor = Math.round(totals.totalAmount * 100);
        const customerName = dto.customerName?.trim() || 'Walk-in customer';

        return tx.order.create({
          data: {
            userId: cashier.id,
            cashierUserId: cashier.id,
            channel: OrderChannel.POS,
            status: OrderStatus.DELIVERED,
            paymentStatus: PaymentStatus.PAID,
            stockHeld: false,
            clientSaleId: dto.clientSaleId,
            promoCode: promo?.code ?? null,
            subtotal: toMoneyDecimal(totals.subtotal),
            deliveryFee: toMoneyDecimal(0),
            taxAmount: toMoneyDecimal(totals.taxAmount),
            vatAmount: toMoneyDecimal(totals.vatAmount),
            discountAmount: toMoneyDecimal(totals.discountAmount),
            totalAmount: toMoneyDecimal(totals.totalAmount),
            shippingName: customerName,
            shippingAddress: 'MK Store',
            shippingCity: 'In-store',
            items: {
              create: pricedItems.map((item) => ({
                productId: item.productId,
                variantId: item.variantId,
                quantity: item.quantity,
                unitPrice: item.unitPrice,
                color: item.color,
                size: item.size,
              })),
            },
            payments: {
              create: {
                provider: dto.paymentMethod,
                reference: `pos-${randomReference()}`,
                amount: toMoneyDecimal(totals.totalAmount),
                amountMinor,
                currency: 'GHS',
                status: PaymentAttemptStatus.SUCCESS,
                channel: dto.paymentMethod.toLowerCase(),
                paidAt: new Date(),
              },
            },
            events: {
              create: [
                {
                  type: OrderEventType.STATUS_CHANGE,
                  toStatus: OrderStatus.DELIVERED,
                  note: 'In-store sale completed. Stock was deducted.',
                  actorUserId: cashier.id,
                },
                {
                  type: OrderEventType.PAYMENT_SUCCEEDED,
                  toStatus: OrderStatus.DELIVERED,
                  note: `Recorded ${dto.paymentMethod.toLowerCase()} payment. No card details were stored.`,
                  actorUserId: cashier.id,
                },
              ],
            },
          },
          include: orderInclude,
        });
      });

      this.logger.log(`POS sale ${order.id} by cashier ${cashier.id}`);
      return new OrderEntity(order);
    } catch (error) {
      // Concurrent offline sync can race on client_sale_id; treat as idempotent success.
      if (
        dto.clientSaleId &&
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const existing = await this.prisma.order.findUnique({
          where: { clientSaleId: dto.clientSaleId },
          include: orderInclude,
        });
        if (existing) {
          return new OrderEntity(existing);
        }
      }
      throw error;
    }
  }
}

function randomReference(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}
