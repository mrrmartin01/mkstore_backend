import { BadRequestException, Injectable } from '@nestjs/common';
import {
  OrderEventType,
  OrderStatus,
  PaymentAttemptStatus,
  PaymentStatus,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '@database/prisma/prisma.service';
import { OrderEntity, type OrderWithItems } from '../entities/order.entity';
import type { PaginatedResult, PaginationQuery } from '@shared/types/pagination.types';
import { buildPaginationMeta, toPrismaSkipTake } from '@shared/utils/pagination.util';
import { toMoneyDecimal, toMoneyNumber } from '@shared/utils/money.util';
import { computeOrderTotals } from '../order-totals';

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

@Injectable()
export class OrdersRepository {
  constructor(private readonly prisma: PrismaService) {}

  async createFromCart(params: {
    userId: string;
    shippingName: string;
    shippingAddress: string;
    shippingCity: string;
    shippingPhone?: string;
    cartId: string;
    actorUserId: string;
    promoCode?: string | null;
    deliveryFee: number;
    taxPercent: number;
    vatPercent: number;
    discountAmount: number;
    items: Array<{
      productId: string;
      variantId: string;
      quantity: number;
    }>;
  }): Promise<OrderEntity> {
    const order = await this.prisma.$transaction(async (tx) => {
      const pricedItems: Array<{
        productId: string;
        variantId: string;
        quantity: number;
        unitPrice: Prisma.Decimal;
        color: string | null;
        size: string | null;
      }> = [];

      for (const item of params.items) {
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
          throw new BadRequestException('One or more variants are out of stock');
        }

        const held = await tx.productVariant.updateMany({
          where: { id: item.variantId, stock: { gte: item.quantity } },
          data: { stock: { decrement: item.quantity } },
        });
        if (held.count !== 1) {
          throw new BadRequestException('One or more variants are out of stock');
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
        discountAmount: params.discountAmount,
        deliveryFee: params.deliveryFee,
        taxPercent: params.taxPercent,
        vatPercent: params.vatPercent,
      });

      const created = await tx.order.create({
        data: {
          userId: params.userId,
          status: OrderStatus.PENDING,
          paymentStatus: PaymentStatus.UNPAID,
          stockHeld: true,
          subtotal: toMoneyDecimal(totals.subtotal),
          deliveryFee: toMoneyDecimal(totals.deliveryFee),
          taxAmount: toMoneyDecimal(totals.taxAmount),
          vatAmount: toMoneyDecimal(totals.vatAmount),
          discountAmount: toMoneyDecimal(totals.discountAmount),
          promoCode: params.promoCode ?? null,
          totalAmount: toMoneyDecimal(totals.totalAmount),
          shippingName: params.shippingName,
          shippingAddress: params.shippingAddress,
          shippingCity: params.shippingCity,
          shippingPhone: params.shippingPhone,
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
          events: {
            create: {
              type: OrderEventType.STATUS_CHANGE,
              toStatus: OrderStatus.PENDING,
              note: 'Order created. Payment has not been collected.',
              actorUserId: params.actorUserId,
            },
          },
        },
        include: orderInclude,
      });

      await tx.cartItem.deleteMany({ where: { cartId: params.cartId } });
      return created;
    });

    return new OrderEntity(order);
  }

  async findById(id: string): Promise<OrderEntity | null> {
    const order = await this.prisma.order.findUnique({
      where: { id },
      include: orderInclude,
    });
    return order ? new OrderEntity(order) : null;
  }

  async findMany(
    query: PaginationQuery,
    where?: Prisma.OrderWhereInput,
  ): Promise<PaginatedResult<OrderEntity>> {
    const { skip, take } = toPrismaSkipTake(query);

    const [items, total] = await Promise.all([
      this.prisma.order.findMany({
        where,
        skip,
        take,
        include: orderInclude,
        orderBy: query.sortBy
          ? { [query.sortBy]: query.sortOrder ?? 'desc' }
          : { createdAt: 'desc' },
      }),
      this.prisma.order.count({ where }),
    ]);

    return {
      items: items.map((o) => new OrderEntity(o as OrderWithItems)),
      pagination: buildPaginationMeta(total, query),
    };
  }

  async updateStatus(params: {
    id: string;
    status: OrderStatus;
    fromStatus: OrderStatus;
    actorUserId: string;
    note?: string;
  }): Promise<OrderEntity> {
    const order = await this.prisma.order.update({
      where: { id: params.id },
      data: {
        status: params.status,
        events: {
          create: {
            type: OrderEventType.STATUS_CHANGE,
            fromStatus: params.fromStatus,
            toStatus: params.status,
            note: params.note,
            actorUserId: params.actorUserId,
          },
        },
      },
      include: orderInclude,
    });
    return new OrderEntity(order);
  }

  async cancelAndRestoreStock(params: {
    id: string;
    fromStatus: OrderStatus;
    actorUserId: string;
    note?: string;
  }): Promise<OrderEntity> {
    const order = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM orders WHERE id = ${params.id} FOR UPDATE`;
      const existing = await tx.order.findUnique({
        where: { id: params.id },
        include: { items: true },
      });
      if (!existing) {
        throw new BadRequestException('Order not found');
      }
      if (existing.status === OrderStatus.CANCELLED) {
        throw new BadRequestException('Order is already cancelled');
      }

      if (existing.stockHeld) {
        for (const item of existing.items) {
          await tx.productVariant.update({
            where: { id: item.variantId },
            data: { stock: { increment: item.quantity } },
          });
        }
      }

      return tx.order.update({
        where: { id: params.id },
        data: {
          status: OrderStatus.CANCELLED,
          stockHeld: false,
          cancelledAt: new Date(),
          events: {
            create: {
              type: OrderEventType.CANCELLED,
              fromStatus: params.fromStatus,
              toStatus: OrderStatus.CANCELLED,
              note: params.note ?? 'Order cancelled. Original lines were kept.',
              actorUserId: params.actorUserId,
            },
          },
          payments: {
            updateMany: {
              where: { status: PaymentAttemptStatus.PENDING },
              data: { status: PaymentAttemptStatus.CANCELLED },
            },
          },
        },
        include: orderInclude,
      });
    });

    return new OrderEntity(order);
  }

  async recordRefundAndRestoreStock(params: {
    id: string;
    actorUserId: string;
    note?: string;
  }): Promise<OrderEntity> {
    const order = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM orders WHERE id = ${params.id} FOR UPDATE`;
      const existing = await tx.order.findUnique({
        where: { id: params.id },
        include: { items: true },
      });
      if (!existing) {
        throw new BadRequestException('Order not found');
      }
      if (existing.paymentStatus === PaymentStatus.REFUNDED) {
        throw new BadRequestException('A refund is already recorded for this order');
      }

      if (existing.stockHeld) {
        for (const item of existing.items) {
          await tx.productVariant.update({
            where: { id: item.variantId },
            data: { stock: { increment: item.quantity } },
          });
        }
      }

      return tx.order.update({
        where: { id: params.id },
        data: {
          paymentStatus: PaymentStatus.REFUNDED,
          stockHeld: false,
          refundedAt: new Date(),
          events: {
            create: {
              type: OrderEventType.REFUND_RECORDED,
              fromStatus: existing.status,
              toStatus: existing.status,
              note: params.note ?? 'Refund recorded. Original order history was kept.',
              actorUserId: params.actorUserId,
            },
          },
        },
        include: orderInclude,
      });
    });

    return new OrderEntity(order);
  }
}
