import { Exclude, Expose, Type } from 'class-transformer';
import type {
  Cart as PrismaCart,
  CartItem as PrismaCartItem,
  Product as PrismaProduct,
  ProductCategory as PrismaCategory,
  ProductVariant as PrismaProductVariant,
} from '@prisma/client';
import { ProductEntity } from '@modules/products/entities/product.entity';
import { ProductVariantEntity } from '@modules/products/entities/product-variant.entity';

export type CartItemWithRelations = PrismaCartItem & {
  variant: PrismaProductVariant & {
    product: PrismaProduct & { category: PrismaCategory };
  };
};

export type CartWithItems = PrismaCart & { items: CartItemWithRelations[] };

@Exclude()
export class CartItemEntity {
  @Expose() id!: string;
  @Expose() cartId!: string;
  @Expose() variantId!: string;
  @Expose() productId!: string;
  @Expose() quantity!: number;
  @Expose() createdAt!: Date;
  @Expose() updatedAt!: Date;

  @Expose()
  @Type(() => ProductVariantEntity)
  variant!: ProductVariantEntity;

  @Expose()
  @Type(() => ProductEntity)
  product!: ProductEntity;

  constructor(partial: CartItemWithRelations) {
    const productEntity = new ProductEntity({
      ...partial.variant.product,
      variants: [partial.variant],
    });

    Object.assign(this, {
      id: partial.id,
      cartId: partial.cartId,
      variantId: partial.variantId,
      productId: partial.variant.productId,
      quantity: partial.quantity,
      createdAt: partial.createdAt,
      updatedAt: partial.updatedAt,
      variant: new ProductVariantEntity(partial.variant),
      product: productEntity,
    });
  }
}

@Exclude()
export class CartEntity {
  @Expose() id!: string;
  @Expose() userId!: string | null;
  @Expose() guestToken!: string | null;
  @Expose() createdAt!: Date;
  @Expose() updatedAt!: Date;

  @Expose()
  @Type(() => CartItemEntity)
  items!: CartItemEntity[];

  constructor(partial: CartWithItems) {
    Object.assign(this, {
      id: partial.id,
      userId: partial.userId,
      guestToken: partial.guestToken,
      createdAt: partial.createdAt,
      updatedAt: partial.updatedAt,
      items: partial.items.map((item) => new CartItemEntity(item)),
    });
  }
}
