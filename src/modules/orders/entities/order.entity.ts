import { Exclude, Expose, Type } from 'class-transformer';
import type {
  Order as PrismaOrder,
  OrderEvent as PrismaOrderEvent,
  OrderEventType,
  OrderItem as PrismaOrderItem,
  OrderChannel,
  OrderStatus,
  PaymentAttempt as PrismaPaymentAttempt,
  PaymentStatus,
  Product as PrismaProduct,
  ProductCategory as PrismaCategory,
  ProductVariant as PrismaProductVariant,
} from '@prisma/client';
import { ProductEntity } from '@modules/products/entities/product.entity';
import { ProductVariantEntity } from '@modules/products/entities/product-variant.entity';
import { toMoneyNumber } from '@shared/utils/money.util';
import { PaymentAttemptEntity } from '@modules/payments/entities/payment-attempt.entity';
import { allowedTransitions } from '../order-state';

export type OrderItemWithRelations = PrismaOrderItem & {
  product: PrismaProduct & { category: PrismaCategory };
  variant: PrismaProductVariant;
};

export type OrderWithItems = PrismaOrder & {
  items: OrderItemWithRelations[];
  events?: PrismaOrderEvent[];
  payments?: PrismaPaymentAttempt[];
};

@Exclude()
export class OrderItemEntity {
  @Expose() id!: string;
  @Expose() orderId!: string;
  @Expose() productId!: string;
  @Expose() variantId!: string;
  @Expose() quantity!: number;
  @Expose() unitPrice!: number;
  @Expose() color!: string | null;
  @Expose() size!: string | null;

  @Expose()
  @Type(() => ProductEntity)
  product!: ProductEntity;

  @Expose()
  @Type(() => ProductVariantEntity)
  variant!: ProductVariantEntity;

  constructor(partial: OrderItemWithRelations) {
    Object.assign(this, {
      id: partial.id,
      orderId: partial.orderId,
      productId: partial.productId,
      variantId: partial.variantId,
      quantity: partial.quantity,
      unitPrice: toMoneyNumber(partial.unitPrice),
      color: partial.color,
      size: partial.size,
      product: new ProductEntity({ ...partial.product, variants: [partial.variant] }),
      variant: new ProductVariantEntity(partial.variant),
    });
  }
}

@Exclude()
export class OrderEventEntity {
  @Expose() id!: string;
  @Expose() type!: OrderEventType;
  @Expose() fromStatus!: OrderStatus | null;
  @Expose() toStatus!: OrderStatus | null;
  @Expose() note!: string | null;
  @Expose() actorUserId!: string | null;
  @Expose() createdAt!: Date;

  constructor(partial: PrismaOrderEvent) {
    Object.assign(this, {
      id: partial.id,
      type: partial.type,
      fromStatus: partial.fromStatus,
      toStatus: partial.toStatus,
      note: partial.note,
      actorUserId: partial.actorUserId,
      createdAt: partial.createdAt,
    });
  }
}

@Exclude()
export class OrderEntity {
  @Expose() id!: string;
  @Expose() userId!: string;
  @Expose() cashierUserId!: string | null;
  @Expose() channel!: OrderChannel;
  @Expose() status!: OrderStatus;
  @Expose() paymentStatus!: PaymentStatus;
  @Expose() stockHeld!: boolean;
  @Expose() subtotal!: number;
  @Expose() deliveryFee!: number;
  @Expose() taxAmount!: number;
  @Expose() vatAmount!: number;
  @Expose() discountAmount!: number;
  @Expose() promoCode!: string | null;
  @Expose() clientSaleId!: string | null;
  @Expose() totalAmount!: number;
  @Expose() shippingName!: string;
  @Expose() shippingAddress!: string;
  @Expose() shippingCity!: string;
  @Expose() shippingPhone!: string | null;
  @Expose() cancelledAt!: Date | null;
  @Expose() refundedAt!: Date | null;
  @Expose() createdAt!: Date;
  @Expose() updatedAt!: Date;
  @Expose() allowedNextStatuses!: OrderStatus[];

  @Expose()
  @Type(() => OrderItemEntity)
  items!: OrderItemEntity[];

  @Expose()
  @Type(() => OrderEventEntity)
  events!: OrderEventEntity[];

  @Expose()
  @Type(() => PaymentAttemptEntity)
  payments!: PaymentAttemptEntity[];

  constructor(partial: OrderWithItems) {
    Object.assign(this, {
      id: partial.id,
      userId: partial.userId,
      cashierUserId: partial.cashierUserId,
      channel: partial.channel,
      status: partial.status,
      paymentStatus: partial.paymentStatus,
      stockHeld: partial.stockHeld,
      subtotal: toMoneyNumber(partial.subtotal),
      deliveryFee: toMoneyNumber(partial.deliveryFee),
      taxAmount: toMoneyNumber(partial.taxAmount),
      vatAmount: toMoneyNumber(partial.vatAmount),
      discountAmount: toMoneyNumber(partial.discountAmount),
      promoCode: partial.promoCode,
      clientSaleId: partial.clientSaleId,
      totalAmount: toMoneyNumber(partial.totalAmount),
      shippingName: partial.shippingName,
      shippingAddress: partial.shippingAddress,
      shippingCity: partial.shippingCity,
      shippingPhone: partial.shippingPhone,
      cancelledAt: partial.cancelledAt,
      refundedAt: partial.refundedAt,
      createdAt: partial.createdAt,
      updatedAt: partial.updatedAt,
      allowedNextStatuses: allowedTransitions(partial.status),
      items: partial.items.map((item) => new OrderItemEntity(item)),
      events: (partial.events ?? []).map((event) => new OrderEventEntity(event)),
      payments: (partial.payments ?? []).map((payment) => new PaymentAttemptEntity(payment)),
    });
  }
}
