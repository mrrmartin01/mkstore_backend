import { Exclude, Expose, Type } from 'class-transformer';
import type {
  Product as PrismaProduct,
  ProductCategory as PrismaCategory,
  ProductVariant as PrismaProductVariant,
} from '@prisma/client';
import { ProductVariantEntity } from './product-variant.entity';
import { CategoryEntity } from '@modules/categories/entities/category.entity';

export type ProductWithRelations = PrismaProduct & {
  variants: PrismaProductVariant[];
  category: PrismaCategory;
};

@Exclude()
export class ProductEntity {
  @Expose() id!: string;
  @Expose() name!: string;
  @Expose() description!: string | null;
  @Expose() imageUrl!: string | null;
  @Expose() categoryId!: string;
  @Expose() isActive!: boolean;
  @Expose() createdAt!: Date;
  @Expose() updatedAt!: Date;

  @Expose()
  @Type(() => CategoryEntity)
  category!: CategoryEntity;

  @Expose()
  @Type(() => ProductVariantEntity)
  variants!: ProductVariantEntity[];

  @Expose()
  get price(): number {
    const active = this.activeVariants;
    if (active.length === 0) return 0;
    return Math.min(...active.map((v) => v.price));
  }

  @Expose()
  get stock(): number {
    return this.activeVariants.reduce((sum, v) => sum + v.stock, 0);
  }

  @Expose()
  get coverImageUrl(): string | null {
    if (this.imageUrl) return this.imageUrl;
    const withImage = this.activeVariants.find((v) => v.imageUrl);
    return withImage?.imageUrl ?? null;
  }

  @Expose()
  get compareAtPrice(): number | null {
    const sale = this.activeVariants
      .filter((v) => v.compareAtPrice != null && v.compareAtPrice > v.price)
      .sort((a, b) => a.price - b.price)[0];
    return sale?.compareAtPrice ?? null;
  }

  @Expose()
  get isOnSale(): boolean {
    return this.compareAtPrice != null;
  }

  private get activeVariants(): ProductVariantEntity[] {
    return (this.variants ?? []).filter((v) => v.isActive);
  }

  constructor(partial: ProductWithRelations) {
    Object.assign(this, {
      id: partial.id,
      name: partial.name,
      description: partial.description,
      imageUrl: partial.imageUrl,
      categoryId: partial.categoryId,
      isActive: partial.isActive,
      createdAt: partial.createdAt,
      updatedAt: partial.updatedAt,
      category: new CategoryEntity(partial.category),
      variants: (partial.variants ?? []).map((v) => new ProductVariantEntity(v)),
    });
  }
}
