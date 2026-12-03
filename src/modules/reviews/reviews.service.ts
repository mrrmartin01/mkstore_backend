import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { OrderChannel, OrderStatus, PaymentStatus } from '@prisma/client';
import { PrismaService } from '@database/prisma/prisma.service';
import { ProductsService } from '@modules/products/products.service';

export type ReviewView = {
  id: string;
  userId: string;
  productId: string;
  rating: number;
  body: string | null;
  isPublished: boolean;
  authorName: string;
  createdAt: Date;
};

@Injectable()
export class ReviewsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly productsService: ProductsService,
  ) {}

  async listPublished(productId: string): Promise<ReviewView[]> {
    await this.productsService.findOne(productId);
    const rows = await this.prisma.review.findMany({
      where: { productId, isPublished: true },
      include: { user: true },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((row) => this.toView(row));
  }

  async create(userId: string, productId: string, rating: number, body?: string): Promise<ReviewView> {
    await this.productsService.findOne(productId);
    const purchased = await this.prisma.orderItem.findFirst({
      where: {
        productId,
        order: {
          userId,
          OR: [
            { paymentStatus: { in: [PaymentStatus.PAID, PaymentStatus.REFUNDED] } },
            { channel: OrderChannel.POS, status: OrderStatus.DELIVERED },
          ],
        },
      },
    });
    if (!purchased) {
      throw new ForbiddenException('You can only review a product you have purchased');
    }

    const existing = await this.prisma.review.findUnique({
      where: { userId_productId: { userId, productId } },
    });
    if (existing) throw new ConflictException('You have already reviewed this product');

    const row = await this.prisma.review.create({
      data: {
        userId,
        productId,
        rating,
        body: body?.trim() || null,
        isPublished: true,
      },
      include: { user: true },
    });
    return this.toView(row);
  }

  async hide(id: string): Promise<ReviewView> {
    const existing = await this.prisma.review.findUnique({
      where: { id },
      include: { user: true },
    });
    if (!existing) throw new NotFoundException('Review not found');
    const row = await this.prisma.review.update({
      where: { id },
      data: { isPublished: false },
      include: { user: true },
    });
    return this.toView(row);
  }

  private toView(row: {
    id: string;
    userId: string;
    productId: string;
    rating: number;
    body: string | null;
    isPublished: boolean;
    createdAt: Date;
    user: { firstName: string; lastName: string };
  }): ReviewView {
    return {
      id: row.id,
      userId: row.userId,
      productId: row.productId,
      rating: row.rating,
      body: row.body,
      isPublished: row.isPublished,
      authorName: `${row.user.firstName} ${row.user.lastName}`.trim(),
      createdAt: row.createdAt,
    };
  }
}
