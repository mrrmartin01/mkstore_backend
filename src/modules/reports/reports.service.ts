import { Injectable } from '@nestjs/common';
import { OrderChannel, PaymentStatus, Prisma } from '@prisma/client';
import { PrismaService } from '@database/prisma/prisma.service';
import { toMoneyNumber } from '@shared/utils/money.util';

export type SalesPeriod = 'daily' | 'weekly' | 'monthly';

const saleWhere: Prisma.OrderWhereInput = {
  status: { not: 'CANCELLED' },
  paymentStatus: { in: [PaymentStatus.PAID, PaymentStatus.REFUNDED] },
};

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  async overview() {
    const now = new Date();
    const startOfToday = startOfDay(now);
    const startOfWeek = addDays(startOfToday, -6);
    const startOfMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));

    const [today, week, month, pending, lowStock, posToday] = await Promise.all([
      this.sumSalesSince(startOfToday),
      this.sumSalesSince(startOfWeek),
      this.sumSalesSince(startOfMonth),
      this.prisma.order.count({
        where: { paymentStatus: PaymentStatus.UNPAID, status: { not: 'CANCELLED' } },
      }),
      this.lowStockCount(),
      this.prisma.order.count({
        where: {
          ...saleWhere,
          channel: OrderChannel.POS,
          createdAt: { gte: startOfToday },
        },
      }),
    ]);

    return {
      todaySales: today.gross,
      weekSales: week.gross,
      monthSales: month.gross,
      todayRefunds: today.refunded,
      paidOrderCount: week.count,
      pendingUnpaidCount: pending,
      lowStockCount: lowStock,
      posSalesToday: posToday,
    };
  }

  async sales(period: SalesPeriod) {
    const now = new Date();
    const from =
      period === 'daily'
        ? addDays(startOfDay(now), -13)
        : period === 'weekly'
          ? addDays(startOfDay(now), -83)
          : new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11, 1));

    const orders = await this.prisma.order.findMany({
      where: { ...saleWhere, createdAt: { gte: from } },
      select: {
        id: true,
        totalAmount: true,
        paymentStatus: true,
        channel: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'asc' },
    });

    const buckets = new Map<
      string,
      { key: string; label: string; gross: number; refunded: number; count: number; posCount: number }
    >();

    for (const order of orders) {
      const key = bucketKey(order.createdAt, period);
      const current = buckets.get(key) ?? {
        key,
        label: bucketLabel(order.createdAt, period),
        gross: 0,
        refunded: 0,
        count: 0,
        posCount: 0,
      };
      const amount = toMoneyNumber(order.totalAmount);
      current.gross = roundMoney(current.gross + amount);
      current.count += 1;
      if (order.paymentStatus === PaymentStatus.REFUNDED) {
        current.refunded = roundMoney(current.refunded + amount);
      }
      if (order.channel === OrderChannel.POS) current.posCount += 1;
      buckets.set(key, current);
    }

    const items = [...buckets.values()].map((item) => ({
      ...item,
      net: roundMoney(item.gross - item.refunded),
    }));

    return {
      period,
      from: from.toISOString(),
      to: now.toISOString(),
      totals: {
        gross: roundMoney(items.reduce((sum, item) => sum + item.gross, 0)),
        refunded: roundMoney(items.reduce((sum, item) => sum + item.refunded, 0)),
        net: roundMoney(items.reduce((sum, item) => sum + item.net, 0)),
        count: items.reduce((sum, item) => sum + item.count, 0),
      },
      items,
    };
  }

  async stock() {
    const threshold = Number(process.env.LOW_STOCK_THRESHOLD ?? 5);
    const variants = await this.prisma.productVariant.findMany({
      where: { isActive: true, product: { isActive: true } },
      select: { stock: true },
    });

    let inStock = 0;
    let lowStock = 0;
    let outOfStock = 0;
    let totalUnits = 0;
    for (const variant of variants) {
      totalUnits += variant.stock;
      if (variant.stock <= 0) outOfStock += 1;
      else if (variant.stock <= threshold) lowStock += 1;
      else inStock += 1;
    }

    return {
      lowStockThreshold: threshold,
      totalVariants: variants.length,
      inStock,
      lowStock,
      outOfStock,
      totalUnits,
    };
  }

  async customers() {
    const orders = await this.prisma.order.findMany({
      where: saleWhere,
      select: {
        userId: true,
        totalAmount: true,
        user: { select: { email: true, firstName: true, lastName: true } },
      },
    });

    const byUser = new Map<
      string,
      { userId: string; name: string; email: string; orderCount: number; totalSpent: number }
    >();

    for (const order of orders) {
      const current = byUser.get(order.userId) ?? {
        userId: order.userId,
        name: `${order.user.firstName} ${order.user.lastName}`,
        email: order.user.email,
        orderCount: 0,
        totalSpent: 0,
      };
      current.orderCount += 1;
      current.totalSpent = roundMoney(current.totalSpent + toMoneyNumber(order.totalAmount));
      byUser.set(order.userId, current);
    }

    return [...byUser.values()].sort((a, b) => b.totalSpent - a.totalSpent).slice(0, 20);
  }

  private async sumSalesSince(from: Date) {
    const orders = await this.prisma.order.findMany({
      where: { ...saleWhere, createdAt: { gte: from } },
      select: { totalAmount: true, paymentStatus: true },
    });
    let gross = 0;
    let refunded = 0;
    for (const order of orders) {
      const amount = toMoneyNumber(order.totalAmount);
      gross += amount;
      if (order.paymentStatus === PaymentStatus.REFUNDED) refunded += amount;
    }
    return {
      gross: roundMoney(gross),
      refunded: roundMoney(refunded),
      count: orders.length,
    };
  }

  private async lowStockCount() {
    const threshold = Number(process.env.LOW_STOCK_THRESHOLD ?? 5);
    return this.prisma.productVariant.count({
      where: {
        isActive: true,
        product: { isActive: true },
        stock: { gt: 0, lte: threshold },
      },
    });
  }
}

function startOfDay(value: Date): Date {
  return new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate()));
}

function addDays(value: Date, days: number): Date {
  const next = new Date(value);
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

function bucketKey(date: Date, period: SalesPeriod): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  if (period === 'daily') return `${year}-${month}-${day}`;
  if (period === 'monthly') return `${year}-${month}`;
  const weekStart = addDays(startOfDay(date), -((date.getUTCDay() + 6) % 7));
  return bucketKey(weekStart, 'daily');
}

function bucketLabel(date: Date, period: SalesPeriod): string {
  if (period === 'monthly') {
    return date.toLocaleString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' });
  }
  return date.toISOString().slice(0, 10);
}

function roundMoney(value: number): number {
  return Number(value.toFixed(2));
}
