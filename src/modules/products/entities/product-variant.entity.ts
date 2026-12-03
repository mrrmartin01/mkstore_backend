import { Exclude, Expose } from 'class-transformer';
import type { ProductVariant as PrismaProductVariant } from '@prisma/client';
import { toMoneyNumber } from '@shared/utils/money.util';

@Exclude()
export class ProductVariantEntity {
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
  @Expose() createdAt!: Date;
  @Expose() updatedAt!: Date;

  constructor(partial: PrismaProductVariant) {
    Object.assign(this, {
      ...partial,
      price: toMoneyNumber(partial.price),
      compareAtPrice:
        partial.compareAtPrice != null ? toMoneyNumber(partial.compareAtPrice) : null,
    });
  }

  get label(): string {
    return [this.color, this.size].filter(Boolean).join(' / ') || 'Default';
  }
}
