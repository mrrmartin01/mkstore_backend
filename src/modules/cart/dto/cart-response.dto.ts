import { Exclude, Expose, Type } from 'class-transformer';
import { ProductResponseDto } from '@modules/products/dto/product-response.dto';
import { ProductVariantResponseDto } from '@modules/products/dto/product-response.dto';
import type { CartEntity, CartItemEntity } from '../entities/cart.entity';

@Exclude()
export class CartItemResponseDto {
  @Expose() id!: string;
  @Expose() productId!: string;
  @Expose() variantId!: string;
  @Expose() quantity!: number;
  @Expose() lineTotal!: number;

  @Expose()
  @Type(() => ProductVariantResponseDto)
  variant!: ProductVariantResponseDto;

  @Expose()
  @Type(() => ProductResponseDto)
  product!: ProductResponseDto;

  constructor(item: CartItemEntity) {
    Object.assign(this, {
      id: item.id,
      productId: item.productId,
      variantId: item.variantId,
      quantity: item.quantity,
      lineTotal: Number((item.variant.price * item.quantity).toFixed(2)),
      variant: new ProductVariantResponseDto(item.variant),
      product: new ProductResponseDto(item.product),
    });
  }
}

@Exclude()
export class CartResponseDto {
  @Expose() id!: string;
  @Expose() userId!: string | null;
  @Expose() guestToken!: string | null;
  @Expose() itemCount!: number;
  @Expose() subtotal!: number;

  @Expose()
  @Type(() => CartItemResponseDto)
  items!: CartItemResponseDto[];

  @Expose() createdAt!: Date;
  @Expose() updatedAt!: Date;

  constructor(cart: CartEntity) {
    const items = cart.items.map((item) => new CartItemResponseDto(item));
    const subtotal = items.reduce((sum, item) => sum + item.lineTotal, 0);

    Object.assign(this, {
      id: cart.id,
      userId: cart.userId,
      guestToken: cart.guestToken,
      items,
      itemCount: items.reduce((sum, item) => sum + item.quantity, 0),
      subtotal: Number(subtotal.toFixed(2)),
      createdAt: cart.createdAt,
      updatedAt: cart.updatedAt,
    });
  }
}
