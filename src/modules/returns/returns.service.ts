import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  NotificationType,
  PaymentStatus,
  ReturnKind,
  ReturnReason,
  ReturnStatus,
  Role,
} from '@prisma/client';
import { PrismaService } from '@database/prisma/prisma.service';
import { canManageCatalogue, canRecordRefund, isStaff } from '@shared/permissions/roles';
import { NotificationsService } from '@modules/notifications/notifications.service';
import type { CreateCustomerReturnDto } from './dto/create-customer-return.dto';
import type { CreateStoreReturnDto } from './dto/create-store-return.dto';
import type { ReviewReturnDto } from './dto/review-return.dto';

export type GoodsReturnView = {
  id: string;
  kind: ReturnKind;
  status: ReturnStatus;
  reason: ReturnReason;
  notes: string | null;
  quantity: number;
  restock: boolean;
  orderId: string | null;
  orderItemId: string | null;
  variantId: string;
  productName: string;
  variantLabel: string;
  requestedById: string;
  reviewedById: string | null;
  reviewedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

@Injectable()
export class ReturnsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  async listForUser(user: { id: string; role: string }): Promise<GoodsReturnView[]> {
    const rows = await this.prisma.goodsReturn.findMany({
      where: isStaff(user.role) ? undefined : { requestedById: user.id, kind: ReturnKind.CUSTOMER },
      include: {
        variant: { include: { product: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return rows.map((row) => this.toView(row));
  }

  async createCustomerReturn(
    user: { id: string; role: string },
    dto: CreateCustomerReturnDto,
  ): Promise<GoodsReturnView> {
    const order = await this.prisma.order.findUnique({
      where: { id: dto.orderId },
      include: { items: true },
    });
    if (!order) throw new NotFoundException('Order not found');
    if (order.userId !== user.id && !isStaff(user.role)) {
      throw new ForbiddenException('Not your order');
    }
    if (order.paymentStatus !== PaymentStatus.PAID) {
      throw new BadRequestException('Only paid orders can be returned');
    }
    if (order.status === 'CANCELLED') {
      throw new BadRequestException('Cancelled orders cannot be returned');
    }

    const item = order.items.find((row) => row.id === dto.orderItemId);
    if (!item) throw new NotFoundException('Order item not found');
    if (dto.quantity > item.quantity) {
      throw new BadRequestException('Return quantity exceeds purchased quantity');
    }

    const already = await this.prisma.goodsReturn.aggregate({
      where: {
        orderItemId: item.id,
        status: { in: [ReturnStatus.PENDING, ReturnStatus.APPROVED, ReturnStatus.COMPLETED] },
      },
      _sum: { quantity: true },
    });
    const used = already._sum.quantity ?? 0;
    if (used + dto.quantity > item.quantity) {
      throw new BadRequestException('Return quantity exceeds remaining returnable quantity');
    }

    const row = await this.prisma.goodsReturn.create({
      data: {
        kind: ReturnKind.CUSTOMER,
        status: ReturnStatus.PENDING,
        reason: dto.reason ?? ReturnReason.DAMAGED,
        notes: dto.notes?.trim() || null,
        quantity: dto.quantity,
        restock: false,
        orderId: order.id,
        orderItemId: item.id,
        variantId: item.variantId,
        requestedById: user.id,
      },
      include: { variant: { include: { product: true } } },
    });

    await this.notifications.notify({
      userId: order.userId,
      type: NotificationType.RETURN,
      title: 'Return request received',
      body: `We received your damaged-goods return request for ${row.variant.product.name}. Staff will review it shortly.`,
      href: `/orders/${order.id}`,
      orderId: order.id,
    });

    return this.toView(row);
  }

  async createStoreReturn(
    user: { id: string; role: string },
    dto: CreateStoreReturnDto,
  ): Promise<GoodsReturnView> {
    if (!canManageCatalogue(user.role) && user.role !== Role.CASHIER) {
      throw new ForbiddenException('Insufficient permissions');
    }

    const variant = await this.prisma.productVariant.findUnique({
      where: { id: dto.variantId },
      include: { product: true },
    });
    if (!variant) throw new NotFoundException('Variant not found');
    if (dto.quantity > variant.stock) {
      throw new BadRequestException('Quantity exceeds current stock');
    }

    const restock = dto.restock === true;
    const row = await this.prisma.$transaction(async (tx) => {
      const created = await tx.goodsReturn.create({
        data: {
          kind: ReturnKind.STORE,
          status: ReturnStatus.COMPLETED,
          reason: dto.reason ?? ReturnReason.DAMAGED,
          notes: dto.notes?.trim() || null,
          quantity: dto.quantity,
          restock,
          variantId: variant.id,
          requestedById: user.id,
          reviewedById: user.id,
          reviewedAt: new Date(),
        },
        include: { variant: { include: { product: true } } },
      });

      // Store returns damaged goods to supplier / write-off: leave saleable stock.
      if (!restock) {
        const updated = await tx.productVariant.updateMany({
          where: { id: variant.id, stock: { gte: dto.quantity } },
          data: { stock: { decrement: dto.quantity } },
        });
        if (updated.count !== 1) {
          throw new BadRequestException('Could not adjust stock for this write-off');
        }
      }

      return created;
    });

    return this.toView(row);
  }

  async review(
    id: string,
    user: { id: string; role: string },
    dto: ReviewReturnDto,
  ): Promise<GoodsReturnView> {
    if (!canRecordRefund(user.role)) {
      throw new ForbiddenException('Insufficient permissions');
    }

    const existing = await this.prisma.goodsReturn.findUnique({
      where: { id },
      include: { variant: { include: { product: true } }, order: true },
    });
    if (!existing) throw new NotFoundException('Return not found');
    if (existing.kind !== ReturnKind.CUSTOMER) {
      throw new BadRequestException('Only customer returns need review');
    }
    if (existing.status !== ReturnStatus.PENDING) {
      throw new BadRequestException('Return already reviewed');
    }

    if (dto.decision === 'REJECTED') {
      const row = await this.prisma.goodsReturn.update({
        where: { id },
        data: {
          status: ReturnStatus.REJECTED,
          reviewedById: user.id,
          reviewedAt: new Date(),
          notes: dto.notes?.trim() || existing.notes,
        },
        include: { variant: { include: { product: true } } },
      });
      await this.notifications.notify({
        userId: existing.requestedById,
        type: NotificationType.RETURN,
        title: 'Return request declined',
        body: `Your return for ${existing.variant.product.name} was declined.`,
        href: existing.orderId ? `/orders/${existing.orderId}` : '/orders',
        orderId: existing.orderId,
      });
      return this.toView(row);
    }

    const restock = dto.restock === true;
    const row = await this.prisma.$transaction(async (tx) => {
      if (restock) {
        await tx.productVariant.update({
          where: { id: existing.variantId },
          data: { stock: { increment: existing.quantity } },
        });
      }

      return tx.goodsReturn.update({
        where: { id },
        data: {
          status: ReturnStatus.COMPLETED,
          restock,
          reviewedById: user.id,
          reviewedAt: new Date(),
          notes: dto.notes?.trim() || existing.notes,
        },
        include: { variant: { include: { product: true } } },
      });
    });

    await this.notifications.notify({
      userId: existing.requestedById,
      type: NotificationType.RETURN,
      title: 'Return approved',
      body: restock
        ? `Your return for ${existing.variant.product.name} was approved and restocked.`
        : `Your damaged return for ${existing.variant.product.name} was approved. Staff will arrange the refund separately if needed.`,
      href: existing.orderId ? `/orders/${existing.orderId}` : '/orders',
      orderId: existing.orderId,
    });

    return this.toView(row);
  }

  private toView(row: {
    id: string;
    kind: ReturnKind;
    status: ReturnStatus;
    reason: ReturnReason;
    notes: string | null;
    quantity: number;
    restock: boolean;
    orderId: string | null;
    orderItemId: string | null;
    variantId: string;
    requestedById: string;
    reviewedById: string | null;
    reviewedAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
    variant: {
      color: string | null;
      size: string | null;
      sku: string;
      product: { name: string };
    };
  }): GoodsReturnView {
    const detail = [row.variant.color, row.variant.size].filter(Boolean).join(' · ');
    return {
      id: row.id,
      kind: row.kind,
      status: row.status,
      reason: row.reason,
      notes: row.notes,
      quantity: row.quantity,
      restock: row.restock,
      orderId: row.orderId,
      orderItemId: row.orderItemId,
      variantId: row.variantId,
      productName: row.variant.product.name,
      variantLabel: detail || row.variant.sku,
      requestedById: row.requestedById,
      reviewedById: row.reviewedById,
      reviewedAt: row.reviewedAt,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }
}
