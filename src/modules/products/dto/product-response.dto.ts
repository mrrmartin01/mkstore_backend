import { Exclude, Expose, Type } from 'class-transformer';
import { CategoryResponseDto } from '@modules/categories/dto/category-response.dto';
import type { ProductEntity } from '../entities/product.entity';
import type { ProductVariantEntity } from '../entities/product-variant.entity';

export function isLowStockQuantity(stock: number, threshold: number): boolean {
  return stock > 0 && stock <= threshold;
}

@Exclude()
export class ProductVariantResponseDto {
  @Expose() id!: string;
  @Expose() productId!: string;
  @Expose() color!: string | null;
  @Expose() size!: string | null;
  @Expose() sku!: string;
  @Expose() price!: number;
  @Expose() compareAtPrice!: number | null;
  @Expose() stock!: number;
  @Expose() imageUrl!: string | null;
  @Expose() isActive!: boolean;
  @Expose() isLowStock!: boolean;
  @Expose() isOutOfStock!: boolean;
  @Expose() label!: string;
  @Expose() createdAt!: Date;
  @Expose() updatedAt!: Date;

  constructor(variant: ProductVariantEntity, lowStockThreshold = 5) {
    Object.assign(this, {
      id: variant.id,
      productId: variant.productId,
      color: variant.color,
      size: variant.size,
      sku: variant.sku,
      price: variant.price,
      compareAtPrice: variant.compareAtPrice,
      stock: variant.stock,
      imageUrl: variant.imageUrl,
      isActive: variant.isActive,
      isLowStock: isLowStockQuantity(variant.stock, lowStockThreshold),
      isOutOfStock: variant.stock < 1,
      label: variant.label,
      createdAt: variant.createdAt,
      updatedAt: variant.updatedAt,
    });
  }
}

@Exclude()
export class ProductResponseDto {
  @Expose() id!: string;
  @Expose() name!: string;
  @Expose() description!: string | null;
  @Expose() imageUrl!: string | null;
  @Expose() coverImageUrl!: string | null;
  @Expose() categoryId!: string;
  @Expose() price!: number;
  @Expose() compareAtPrice!: number | null;
  @Expose() isOnSale!: boolean;
  @Expose() stock!: number;
  @Expose() isActive!: boolean;
  @Expose() isLowStock!: boolean;
  @Expose() isOutOfStock!: boolean;
  @Expose() createdAt!: Date;
  @Expose() updatedAt!: Date;

  @Expose()
  @Type(() => CategoryResponseDto)
  category!: CategoryResponseDto;

  @Expose()
  @Type(() => ProductVariantResponseDto)
  variants!: ProductVariantResponseDto[];

  constructor(product: ProductEntity, lowStockThreshold = 5) {
    const variants = (product.variants ?? []).map(
      (v) => new ProductVariantResponseDto(v, lowStockThreshold),
    );
    Object.assign(this, {
      id: product.id,
      name: product.name,
      description: product.description,
      imageUrl: product.imageUrl,
      coverImageUrl: product.coverImageUrl,
      categoryId: product.categoryId,
      category: new CategoryResponseDto(product.category),
      price: product.price,
      compareAtPrice: product.compareAtPrice,
      isOnSale: product.isOnSale,
      stock: product.stock,
      isActive: product.isActive,
      isLowStock: variants.some((v) => v.isActive && v.isLowStock),
      isOutOfStock: product.stock < 1,
      createdAt: product.createdAt,
      updatedAt: product.updatedAt,
      variants,
    });
  }
}
