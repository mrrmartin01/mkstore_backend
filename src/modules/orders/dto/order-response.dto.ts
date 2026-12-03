import { Exclude, Expose, Type } from 'class-transformer';
import type { OrderChannel, OrderEventType, OrderStatus, PaymentStatus } from '@prisma/client';
import {
  ProductResponseDto,
  ProductVariantResponseDto,
} from '@modules/products/dto/product-response.dto';
import { PaymentAttemptResponseDto } from '@modules/payments/dto/payment-attempt-response.dto';
import type { OrderEntity, OrderEventEntity, OrderItemEntity } from '../entities/order.entity';

@Exclude()
export class OrderItemResponseDto {
  @Expose() id!: string;
  @Expose() productId!: string;
  @Expose() variantId!: string;
  @Expose() quantity!: number;
  @Expose() unitPrice!: number;
  @Expose() lineTotal!: number;
  @Expose() color!: string | null;
  @Expose() size!: string | null;

  @Expose()
  @Type(() => ProductResponseDto)
  product!: ProductResponseDto;

  @Expose()
  @Type(() => ProductVariantResponseDto)
  variant!: ProductVariantResponseDto;

  constructor(item: OrderItemEntity) {
    Object.assign(this, {
      id: item.id,
      productId: item.productId,
      variantId: item.variantId,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      lineTotal: Number((item.unitPrice * item.quantity).toFixed(2)),
      color: item.color,
      size: item.size,
      product: new ProductResponseDto(item.product),
      variant: new ProductVariantResponseDto(item.variant),
    });
  }
}

@Exclude()
export class OrderEventResponseDto {
  @Expose() id!: string;
  @Expose() type!: OrderEventType;
  @Expose() fromStatus!: OrderStatus | null;
  @Expose() toStatus!: OrderStatus | null;
  @Expose() note!: string | null;
  @Expose() createdAt!: Date;

  constructor(event: OrderEventEntity) {
    Object.assign(this, {
      id: event.id,
      type: event.type,
      fromStatus: event.fromStatus,
      toStatus: event.toStatus,
      note: event.note,
      createdAt: event.createdAt,
    });
  }
}

@Exclude()
export class OrderResponseDto {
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
  @Type(() => OrderItemResponseDto)
  items!: OrderItemResponseDto[];

  @Expose()
  @Type(() => OrderEventResponseDto)
  events!: OrderEventResponseDto[];

  @Expose()
  @Type(() => PaymentAttemptResponseDto)
  payments!: PaymentAttemptResponseDto[];

  constructor(order: OrderEntity) {
    Object.assign(this, {
      id: order.id,
      userId: order.userId,
      cashierUserId: order.cashierUserId,
      channel: order.channel,
      status: order.status,
      paymentStatus: order.paymentStatus,
      stockHeld: order.stockHeld,
      subtotal: order.subtotal,
      deliveryFee: order.deliveryFee,
      taxAmount: order.taxAmount,
      vatAmount: order.vatAmount,
      discountAmount: order.discountAmount,
      promoCode: order.promoCode,
      clientSaleId: order.clientSaleId,
      totalAmount: order.totalAmount,
      shippingName: order.shippingName,
      shippingAddress: order.shippingAddress,
      shippingCity: order.shippingCity,
      shippingPhone: order.shippingPhone,
      cancelledAt: order.cancelledAt,
      refundedAt: order.refundedAt,
      createdAt: order.createdAt,
      updatedAt: order.updatedAt,
      allowedNextStatuses: order.allowedNextStatuses,
      items: order.items.map((item) => new OrderItemResponseDto(item)),
      events: order.events.map((event) => new OrderEventResponseDto(event)),
      payments: (order.payments ?? []).map((payment) => new PaymentAttemptResponseDto(payment)),
    });
  }
}
