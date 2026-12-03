import { Injectable } from '@nestjs/common';
import { PrismaService } from '@database/prisma/prisma.service';
import { CartEntity, type CartWithItems } from '../entities/cart.entity';

const cartInclude = {
  items: {
    include: {
      variant: {
        include: { product: { include: { category: true } } },
      },
    },
    orderBy: { createdAt: 'asc' as const },
  },
};

@Injectable()
export class CartRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findByUserId(userId: string): Promise<CartEntity | null> {
    const cart = await this.prisma.cart.findUnique({
      where: { userId },
      include: cartInclude,
    });
    return cart ? new CartEntity(cart as CartWithItems) : null;
  }

  async createForUser(userId: string): Promise<CartEntity> {
    const cart = await this.prisma.cart.create({
      data: { userId },
      include: cartInclude,
    });
    return new CartEntity(cart as CartWithItems);
  }

  async findByGuestToken(guestToken: string): Promise<CartEntity | null> {
    const cart = await this.prisma.cart.findUnique({
      where: { guestToken },
      include: cartInclude,
    });
    return cart ? new CartEntity(cart as CartWithItems) : null;
  }

  async createForGuest(guestToken: string): Promise<CartEntity> {
    const cart = await this.prisma.cart.create({
      data: { guestToken },
      include: cartInclude,
    });
    return new CartEntity(cart as CartWithItems);
  }

  async mergeGuestIntoUser(userId: string, guestToken: string): Promise<CartEntity> {
    const guest = await this.prisma.cart.findUnique({
      where: { guestToken },
      include: { items: true },
    });
    if (!guest || guest.userId === userId) {
      return this.findByUserId(userId).then((cart) => cart ?? this.createForUser(userId));
    }

    let userCart = await this.prisma.cart.findUnique({ where: { userId } });
    if (!userCart) {
      userCart = await this.prisma.cart.create({ data: { userId } });
    }

    for (const item of guest.items) {
      await this.prisma.cartItem.upsert({
        where: { cartId_variantId: { cartId: userCart.id, variantId: item.variantId } },
        create: { cartId: userCart.id, variantId: item.variantId, quantity: item.quantity },
        update: { quantity: { increment: item.quantity } },
      });
    }

    await this.prisma.cart.delete({ where: { id: guest.id } });
    const merged = await this.prisma.cart.findUniqueOrThrow({
      where: { id: userCart.id },
      include: cartInclude,
    });
    return new CartEntity(merged as CartWithItems);
  }

  async upsertItem(cartId: string, variantId: string, quantity: number): Promise<CartEntity> {
    await this.prisma.cartItem.upsert({
      where: { cartId_variantId: { cartId, variantId } },
      create: { cartId, variantId, quantity },
      update: { quantity: { increment: quantity } },
    });

    const cart = await this.prisma.cart.findUniqueOrThrow({
      where: { id: cartId },
      include: cartInclude,
    });
    return new CartEntity(cart as CartWithItems);
  }

  async setItemQuantity(cartId: string, variantId: string, quantity: number): Promise<CartEntity> {
    await this.prisma.cartItem.update({
      where: { cartId_variantId: { cartId, variantId } },
      data: { quantity },
    });

    const cart = await this.prisma.cart.findUniqueOrThrow({
      where: { id: cartId },
      include: cartInclude,
    });
    return new CartEntity(cart as CartWithItems);
  }

  async removeItem(cartId: string, variantId: string): Promise<CartEntity> {
    await this.prisma.cartItem.delete({
      where: { cartId_variantId: { cartId, variantId } },
    });

    const cart = await this.prisma.cart.findUniqueOrThrow({
      where: { id: cartId },
      include: cartInclude,
    });
    return new CartEntity(cart as CartWithItems);
  }

  async clearItems(cartId: string): Promise<CartEntity> {
    await this.prisma.cartItem.deleteMany({ where: { cartId } });

    const cart = await this.prisma.cart.findUniqueOrThrow({
      where: { id: cartId },
      include: cartInclude,
    });
    return new CartEntity(cart as CartWithItems);
  }

  async findItem(cartId: string, variantId: string) {
    return this.prisma.cartItem.findUnique({
      where: { cartId_variantId: { cartId, variantId } },
    });
  }
}
