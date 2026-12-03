import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '@database/prisma/prisma.service';
import { ProductEntity } from '../entities/product.entity';
import { ProductVariantEntity } from '../entities/product-variant.entity';
import type { PaginatedResult, PaginationQuery } from '@shared/types/pagination.types';
import { buildPaginationMeta, toPrismaSkipTake } from '@shared/utils/pagination.util';
import { toMoneyDecimal, toMoneyNumber } from '@shared/utils/money.util';

const productInclude = {
  category: true,
  variants: { orderBy: [{ color: 'asc' as const }, { size: 'asc' as const }] },
} satisfies Prisma.ProductInclude;

export type VariantWriteInput = {
  id?: string;
  color?: string;
  size?: string;
  sku: string;
  price: number;
  compareAtPrice?: number;
  stock?: number;
  imageUrl?: string;
  isActive?: boolean;
};

export type ProductListSort = 'newest' | 'popular';

export type InventoryRow = {
  variantId: string;
  productId: string;
  productName: string;
  categoryName: string;
  sku: string;
  color: string | null;
  size: string | null;
  price: number;
  stock: number;
  isActive: boolean;
};

export type AdjustStockResult =
  { ok: true; variant: ProductVariantEntity } | { ok: false; reason: 'missing' | 'negative' };

@Injectable()
export class ProductsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(data: Prisma.ProductCreateInput): Promise<ProductEntity> {
    const product = await this.prisma.product.create({
      data,
      include: productInclude,
    });
    return new ProductEntity(product);
  }

  async findById(id: string): Promise<ProductEntity | null> {
    const product = await this.prisma.product.findUnique({
      where: { id },
      include: productInclude,
    });
    return product ? new ProductEntity(product) : null;
  }

  async findVariantById(id: string): Promise<ProductVariantEntity | null> {
    const variant = await this.prisma.productVariant.findUnique({ where: { id } });
    return variant ? new ProductVariantEntity(variant) : null;
  }

  async skuExists(
    sku: string,
    options?: { excludeVariantId?: string; excludeProductId?: string },
  ): Promise<boolean> {
    const count = await this.prisma.productVariant.count({
      where: {
        sku,
        ...(options?.excludeVariantId ? { id: { not: options.excludeVariantId } } : {}),
        ...(options?.excludeProductId ? { productId: { not: options.excludeProductId } } : {}),
      },
    });
    return count > 0;
  }

  async findMany(
    query: PaginationQuery,
    where?: Prisma.ProductWhereInput,
    sort: ProductListSort = 'newest',
  ): Promise<PaginatedResult<ProductEntity>> {
    const { skip, take } = toPrismaSkipTake(query);
    const orderBy: Prisma.ProductOrderByWithRelationInput[] =
      sort === 'popular'
        ? [{ orderItems: { _count: 'desc' } }, { createdAt: 'desc' }]
        : [{ createdAt: 'desc' }];

    const [items, total] = await Promise.all([
      this.prisma.product.findMany({
        where,
        skip,
        take,
        include: productInclude,
        orderBy,
      }),
      this.prisma.product.count({ where }),
    ]);

    return {
      items: items.map((p) => new ProductEntity(p)),
      pagination: buildPaginationMeta(total, query),
    };
  }

  async update(id: string, data: Prisma.ProductUpdateInput): Promise<ProductEntity> {
    const product = await this.prisma.product.update({
      where: { id },
      data,
      include: productInclude,
    });
    return new ProductEntity(product);
  }

  async syncVariants(productId: string, variants: VariantWriteInput[]): Promise<ProductEntity> {
    await this.prisma.$transaction(async (tx) => {
      const existing = await tx.productVariant.findMany({ where: { productId } });
      const existingById = new Map(existing.map((v) => [v.id, v]));
      const keepIds = new Set<string>();

      for (const variant of variants) {
        const sku = variant.sku.trim();
        const data = {
          color: variant.color,
          size: variant.size,
          sku,
          price: toMoneyDecimal(variant.price),
          compareAtPrice:
            variant.compareAtPrice != null ? toMoneyDecimal(variant.compareAtPrice) : null,
          stock: variant.stock ?? 0,
          imageUrl: variant.imageUrl,
          isActive: variant.isActive ?? true,
        };

        const byId = variant.id ? existingById.get(variant.id) : undefined;
        const bySku = existing.find((row) => row.sku === sku && !keepIds.has(row.id));
        const match = byId ?? bySku;

        if (match) {
          await tx.productVariant.update({
            where: { id: match.id },
            data,
          });
          keepIds.add(match.id);
        } else {
          const created = await tx.productVariant.create({
            data: { productId, ...data },
          });
          keepIds.add(created.id);
        }
      }

      const toRemove = existing.filter((v) => !keepIds.has(v.id));
      for (const variant of toRemove) {
        const [cartCount, orderCount] = await Promise.all([
          tx.cartItem.count({ where: { variantId: variant.id } }),
          tx.orderItem.count({ where: { variantId: variant.id } }),
        ]);
        if (cartCount + orderCount > 0) {
          await tx.productVariant.update({
            where: { id: variant.id },
            data: { isActive: false },
          });
        } else {
          await tx.productVariant.delete({ where: { id: variant.id } });
        }
      }
    });

    return (await this.findById(productId))!;
  }

  async addVariants(productId: string, variants: VariantWriteInput[]): Promise<ProductEntity> {
    await this.prisma.$transaction(async (tx) => {
      for (const variant of variants) {
        await tx.productVariant.create({
          data: {
            productId,
            color: variant.color,
            size: variant.size,
            sku: variant.sku.trim(),
            price: toMoneyDecimal(variant.price),
            compareAtPrice:
              variant.compareAtPrice != null ? toMoneyDecimal(variant.compareAtPrice) : null,
            stock: variant.stock ?? 0,
            imageUrl: variant.imageUrl,
            isActive: variant.isActive ?? true,
          },
        });
      }
    });

    return (await this.findById(productId))!;
  }

  async adjustStock(
    variantId: string,
    params: { delta?: number; quantity?: number },
  ): Promise<AdjustStockResult> {
    return this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<Array<{ id: string; stock: number | bigint | string }>>(
        Prisma.sql`SELECT id, stock FROM product_variants WHERE id = ${variantId} FOR UPDATE`,
      );
      const current = rows[0];
      if (!current) return { ok: false as const, reason: 'missing' as const };

      const currentStock = Number(current.stock);
      const next =
        params.quantity !== undefined ? params.quantity : currentStock + (params.delta ?? 0);

      if (next < 0) {
        return { ok: false as const, reason: 'negative' as const };
      }

      const variant = await tx.productVariant.update({
        where: { id: variantId },
        data: { stock: next },
      });
      return { ok: true as const, variant: new ProductVariantEntity(variant) };
    });
  }

  async findInventory(
    query: PaginationQuery,
    where: Prisma.ProductVariantWhereInput,
  ): Promise<PaginatedResult<InventoryRow>> {
    const { skip, take } = toPrismaSkipTake(query);

    const [items, total] = await Promise.all([
      this.prisma.productVariant.findMany({
        where,
        skip,
        take,
        include: { product: { include: { category: true } } },
        orderBy: [{ stock: 'asc' }, { sku: 'asc' }],
      }),
      this.prisma.productVariant.count({ where }),
    ]);

    return {
      items: items.map((row) => ({
        variantId: row.id,
        productId: row.productId,
        productName: row.product.name,
        categoryName: row.product.category.name,
        sku: row.sku,
        color: row.color,
        size: row.size,
        price: toMoneyNumber(row.price),
        stock: row.stock,
        isActive: row.isActive && row.product.isActive,
      })),
      pagination: buildPaginationMeta(total, query),
    };
  }

  async findActiveVariantFacets(): Promise<
    Array<{ size: string | null; color: string | null; price: Prisma.Decimal }>
  > {
    return this.prisma.productVariant.findMany({
      where: { isActive: true, product: { isActive: true } },
      select: { size: true, color: true, price: true },
    });
  }

  async delete(id: string): Promise<void> {
    await this.prisma.product.delete({ where: { id } });
  }
}
