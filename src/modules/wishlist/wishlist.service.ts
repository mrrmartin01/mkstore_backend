import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@database/prisma/prisma.service';
import { ProductsService } from '@modules/products/products.service';
import { ProductEntity } from '@modules/products/entities/product.entity';
import { ProductResponseDto } from '@modules/products/dto/product-response.dto';

export type WishlistItemView = {
  id: string;
  productId: string;
  createdAt: Date;
  product: ProductResponseDto;
};

@Injectable()
export class WishlistService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly productsService: ProductsService,
  ) {}

  async list(userId: string): Promise<WishlistItemView[]> {
    const rows = await this.prisma.wishlistItem.findMany({
      where: { userId },
      include: { product: { include: { category: true, variants: true } } },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((row) => ({
      id: row.id,
      productId: row.productId,
      createdAt: row.createdAt,
      product: this.productsService.toProductDto(new ProductEntity(row.product)),
    }));
  }

  async add(userId: string, productId: string): Promise<WishlistItemView[]> {
    await this.productsService.findOne(productId);
    await this.prisma.wishlistItem.upsert({
      where: { userId_productId: { userId, productId } },
      create: { userId, productId },
      update: {},
    });
    return this.list(userId);
  }

  async remove(userId: string, productId: string): Promise<WishlistItemView[]> {
    const existing = await this.prisma.wishlistItem.findUnique({
      where: { userId_productId: { userId, productId } },
    });
    if (!existing) throw new NotFoundException('Wishlist item not found');
    await this.prisma.wishlistItem.delete({ where: { id: existing.id } });
    return this.list(userId);
  }
}
