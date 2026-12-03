import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Prisma } from '@prisma/client';
import { CategoriesService } from '@modules/categories/categories.service';
import { toMoneyDecimal, toMoneyNumber } from '@shared/utils/money.util';
import type { PaginatedResult } from '@shared/types/pagination.types';
import { normalizePaginationQuery } from '@shared/utils/pagination.util';
import type { AddProductVariantDto } from './dto/add-product-variants.dto';
import type { CreateProductDto } from './dto/create-product.dto';
import type { UpdateProductDto } from './dto/update-product.dto';
import type { ListProductsQueryDto } from './dto/list-products-query.dto';
import type { AdjustStockDto } from './dto/adjust-stock.dto';
import {
  InventoryItemResponseDto,
  ProductFacetsResponseDto,
} from './dto/inventory-item-response.dto';
import { isLowStockQuantity, ProductResponseDto } from './dto/product-response.dto';
import type { ProductEntity } from './entities/product.entity';
import type { ProductVariantEntity } from './entities/product-variant.entity';
import { ProductsRepository } from './repositories/products.repository';

@Injectable()
export class ProductsService {
  private readonly logger = new Logger(ProductsService.name);
  readonly lowStockThreshold: number;

  constructor(
    private readonly productsRepository: ProductsRepository,
    private readonly categoriesService: CategoriesService,
    config: ConfigService,
  ) {
    this.lowStockThreshold = config.get<number>('app.lowStockThreshold', 5);
  }

  toProductDto(product: ProductEntity): ProductResponseDto {
    return new ProductResponseDto(product, this.lowStockThreshold);
  }

  private async assertUniqueSkus(skus: string[], excludeProductId?: string): Promise<void> {
    const normalized = skus.map((s) => s.trim());
    if (new Set(normalized).size !== normalized.length) {
      throw new ConflictException('Variant SKUs must be unique');
    }
    for (const sku of normalized) {
      if (await this.productsRepository.skuExists(sku, { excludeProductId })) {
        throw new ConflictException(`SKU ${sku} is already in use`);
      }
    }
  }

  async create(dto: CreateProductDto): Promise<ProductEntity> {
    if (!dto.variants?.length) {
      throw new BadRequestException('At least one variant is required');
    }

    await this.categoriesService.findOne(dto.categoryId);
    await this.assertUniqueSkus(dto.variants.map((v) => v.sku));

    const product = await this.productsRepository.create({
      name: dto.name,
      description: dto.description,
      imageUrl: dto.imageUrl,
      isActive: dto.isActive ?? true,
      category: { connect: { id: dto.categoryId } },
      variants: {
        create: dto.variants.map((v) => ({
          color: v.color,
          size: v.size,
          sku: v.sku,
          price: toMoneyDecimal(v.price),
          compareAtPrice: v.compareAtPrice != null ? toMoneyDecimal(v.compareAtPrice) : null,
          stock: v.stock ?? 0,
          imageUrl: v.imageUrl,
          isActive: v.isActive ?? true,
        })),
      },
    });
    this.logger.log(`Product created with id ${product.id}`);
    return product;
  }

  async findAll(
    rawQuery: ListProductsQueryDto,
    options?: { includeInactive?: boolean },
  ): Promise<PaginatedResult<ProductEntity>> {
    const query = normalizePaginationQuery(rawQuery);
    const where: Prisma.ProductWhereInput = {};

    if (!options?.includeInactive) {
      where.isActive = true;
    }

    if (rawQuery.categoryId) {
      where.categoryId = rawQuery.categoryId;
    }

    if (rawQuery.search?.trim()) {
      const term = rawQuery.search.trim();
      where.OR = [
        { name: { contains: term, mode: 'insensitive' } },
        { description: { contains: term, mode: 'insensitive' } },
        { variants: { some: { sku: { contains: term, mode: 'insensitive' } } } },
      ];
    }

    const variantFilter: Prisma.ProductVariantWhereInput = {};
    if (!options?.includeInactive) {
      variantFilter.isActive = true;
    }
    if (rawQuery.size) {
      variantFilter.size = { equals: rawQuery.size, mode: 'insensitive' };
    }
    if (rawQuery.color) {
      variantFilter.color = { equals: rawQuery.color, mode: 'insensitive' };
    }
    if (rawQuery.minPrice !== undefined || rawQuery.maxPrice !== undefined) {
      variantFilter.price = {
        ...(rawQuery.minPrice !== undefined ? { gte: rawQuery.minPrice } : {}),
        ...(rawQuery.maxPrice !== undefined ? { lte: rawQuery.maxPrice } : {}),
      };
    }
    if (rawQuery.lowStock) {
      variantFilter.stock = { gt: 0, lte: this.lowStockThreshold };
    }
    if (rawQuery.onSale) {
      variantFilter.compareAtPrice = { not: null, gt: 0 };
    }

    if (Object.keys(variantFilter).length > 0) {
      where.variants = { some: variantFilter };
    }

    return this.productsRepository.findMany(query, where, rawQuery.sort ?? 'newest');
  }

  async findOne(id: string, options?: { includeInactive?: boolean }): Promise<ProductEntity> {
    const product = await this.productsRepository.findById(id);
    if (!product || (!options?.includeInactive && !product.isActive)) {
      throw new NotFoundException('Product not found');
    }
    return product;
  }

  async findVariant(variantId: string): Promise<ProductVariantEntity> {
    const variant = await this.productsRepository.findVariantById(variantId);
    if (!variant || !variant.isActive) {
      throw new NotFoundException('Product variant not found');
    }
    const product = await this.productsRepository.findById(variant.productId);
    if (!product || !product.isActive) {
      throw new NotFoundException('Product not found');
    }
    return variant;
  }

  async update(id: string, dto: UpdateProductDto): Promise<ProductEntity> {
    const existing = await this.findOne(id, { includeInactive: true });

    const { variants, categoryId, ...productFields } = dto;
    const data: Prisma.ProductUpdateInput = { ...productFields };

    if (categoryId) {
      await this.categoriesService.findOne(categoryId);
      data.category = { connect: { id: categoryId } };
    }

    if (Object.keys(data).length > 0) {
      await this.productsRepository.update(id, data);
    }

    if (variants !== undefined) {
      if (variants.length === 0) {
        throw new BadRequestException('At least one variant is required');
      }

      const existingIds = new Set(existing.variants.map((v) => v.id));
      for (const variant of variants) {
        if (variant.id && !existingIds.has(variant.id)) {
          throw new BadRequestException('Variant does not belong to this product');
        }
      }

      await this.assertUniqueSkus(
        variants.map((v) => v.sku),
        id,
      );

      return this.productsRepository.syncVariants(
        id,
        variants.map((v) => ({
          id: v.id,
          color: v.color,
          size: v.size,
          sku: v.sku,
          price: v.price,
          compareAtPrice: v.compareAtPrice,
          stock: v.stock,
          imageUrl: v.imageUrl,
          isActive: v.isActive,
        })),
      );
    }

    return this.findOne(id, { includeInactive: true });
  }

  async addVariants(productId: string, variants: AddProductVariantDto[]): Promise<ProductEntity> {
    if (!variants.length) {
      throw new BadRequestException('At least one variant is required');
    }

    const product = await this.findOne(productId, { includeInactive: true });
    const optionKey = (color?: string | null, size?: string | null): string =>
      `${(color ?? '').trim().toLowerCase()}|${(size ?? '').trim().toLowerCase()}`;

    const taken = new Set(
      product.variants.map((variant) => optionKey(variant.color, variant.size)),
    );
    const seen = new Set<string>();

    for (const variant of variants) {
      if (!variant.color && !variant.size) {
        throw new BadRequestException('Each variant needs a colour or a size');
      }
      const key = optionKey(variant.color, variant.size);
      const label = [variant.color, variant.size].filter(Boolean).join(' / ');
      if (seen.has(key) || taken.has(key)) {
        throw new ConflictException(`${product.name} already has a ${label} variant`);
      }
      seen.add(key);
    }

    await this.assertUniqueSkus(variants.map((variant) => variant.sku));

    const updated = await this.productsRepository.addVariants(
      productId,
      variants.map((variant) => ({
        color: variant.color,
        size: variant.size,
        sku: variant.sku,
        price: variant.price,
        compareAtPrice: variant.compareAtPrice,
        stock: variant.stock,
        imageUrl: variant.imageUrl,
        isActive: variant.isActive,
      })),
    );
    this.logger.log(`Added ${variants.length} variant(s) to product ${productId}`);
    return updated;
  }

  async remove(id: string): Promise<void> {
    await this.findOne(id, { includeInactive: true });
    await this.productsRepository.update(id, { isActive: false });
    this.logger.log(`Product soft-deleted with id ${id}`);
  }

  async adjustStock(variantId: string, dto: AdjustStockDto): Promise<ProductEntity> {
    if (dto.delta === undefined && dto.quantity === undefined) {
      throw new BadRequestException('Provide either delta or quantity');
    }
    if (dto.delta !== undefined && dto.quantity !== undefined) {
      throw new BadRequestException('Provide either delta or quantity, not both');
    }

    const result = await this.productsRepository.adjustStock(variantId, {
      delta: dto.delta,
      quantity: dto.quantity,
    });

    if (!result.ok && result.reason === 'missing') {
      throw new NotFoundException('Product variant not found');
    }
    if (!result.ok) {
      throw new BadRequestException('Stock cannot be negative');
    }

    this.logger.log(`Stock adjusted for variant ${variantId}`);
    return this.findOne(result.variant.productId, { includeInactive: true });
  }

  async findInventory(
    rawQuery: ListProductsQueryDto,
  ): Promise<PaginatedResult<InventoryItemResponseDto>> {
    const query = normalizePaginationQuery(rawQuery);
    const where: Prisma.ProductVariantWhereInput = {};

    if (rawQuery.categoryId) {
      where.product = { categoryId: rawQuery.categoryId };
    }

    if (rawQuery.search?.trim()) {
      const term = rawQuery.search.trim();
      where.OR = [
        { sku: { contains: term, mode: 'insensitive' } },
        { product: { name: { contains: term, mode: 'insensitive' } } },
      ];
    }

    if (rawQuery.lowStock) {
      where.stock = { gt: 0, lte: this.lowStockThreshold };
    }

    const result = await this.productsRepository.findInventory(query, where);
    return {
      items: result.items.map(
        (row) =>
          new InventoryItemResponseDto({
            ...row,
            isLowStock: isLowStockQuantity(row.stock, this.lowStockThreshold),
            isOutOfStock: row.stock < 1,
          }),
      ),
      pagination: result.pagination,
    };
  }

  async getFacets(): Promise<ProductFacetsResponseDto> {
    const rows = await this.productsRepository.findActiveVariantFacets();
    const sizes = [
      ...new Set(rows.map((r) => r.size).filter((value): value is string => Boolean(value))),
    ].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    const colors = [
      ...new Set(rows.map((r) => r.color).filter((value): value is string => Boolean(value))),
    ].sort((a, b) => a.localeCompare(b));
    const prices = rows.map((r) => toMoneyNumber(r.price));

    return new ProductFacetsResponseDto({
      sizes,
      colors,
      minPrice: prices.length ? Math.min(...prices) : 0,
      maxPrice: prices.length ? Math.max(...prices) : 0,
      lowStockThreshold: this.lowStockThreshold,
    });
  }
}
