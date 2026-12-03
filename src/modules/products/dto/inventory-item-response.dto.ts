import { Exclude, Expose } from 'class-transformer';

@Exclude()
export class InventoryItemResponseDto {
  @Expose() variantId!: string;
  @Expose() productId!: string;
  @Expose() productName!: string;
  @Expose() categoryName!: string;
  @Expose() sku!: string;
  @Expose() color!: string | null;
  @Expose() size!: string | null;
  @Expose() price!: number;
  @Expose() stock!: number;
  @Expose() isActive!: boolean;
  @Expose() isLowStock!: boolean;
  @Expose() isOutOfStock!: boolean;

  constructor(partial: InventoryItemResponseDto) {
    Object.assign(this, partial);
  }
}

@Exclude()
export class ProductFacetsResponseDto {
  @Expose() sizes!: string[];
  @Expose() colors!: string[];
  @Expose() minPrice!: number;
  @Expose() maxPrice!: number;
  @Expose() lowStockThreshold!: number;

  constructor(partial: ProductFacetsResponseDto) {
    Object.assign(this, partial);
  }
}
