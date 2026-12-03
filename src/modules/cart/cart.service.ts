import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ProductsService } from '@modules/products/products.service';
import { createGuestToken } from '@shared/utils/guest-token.util';
import type { AddCartItemDto } from './dto/add-cart-item.dto';
import type { UpdateCartItemDto } from './dto/update-cart-item.dto';
import type { CartEntity } from './entities/cart.entity';
import { CartRepository } from './repositories/cart.repository';

export type CartActor = {
  userId?: string;
  guestToken?: string;
};

@Injectable()
export class CartService {
  private readonly logger = new Logger(CartService.name);

  constructor(
    private readonly cartRepository: CartRepository,
    private readonly productsService: ProductsService,
  ) {}

  async resolveCart(actor: CartActor): Promise<{ cart: CartEntity; guestToken?: string }> {
    if (actor.userId) {
      if (actor.guestToken) {
        const cart = await this.cartRepository.mergeGuestIntoUser(actor.userId, actor.guestToken);
        return { cart };
      }
      const existing = await this.cartRepository.findByUserId(actor.userId);
      return { cart: existing ?? (await this.cartRepository.createForUser(actor.userId)) };
    }

    const token = actor.guestToken ?? createGuestToken();
    const existing = await this.cartRepository.findByGuestToken(token);
    return {
      cart: existing ?? (await this.cartRepository.createForGuest(token)),
      guestToken: token,
    };
  }

  async getCart(actor: CartActor): Promise<{ cart: CartEntity; guestToken?: string }> {
    return this.resolveCart(actor);
  }

  async addItem(actor: CartActor, dto: AddCartItemDto): Promise<{ cart: CartEntity; guestToken?: string }> {
    const variant = await this.productsService.findVariant(dto.variantId);
    const resolved = await this.resolveCart(actor);
    const existingItem = await this.cartRepository.findItem(resolved.cart.id, dto.variantId);
    const nextQuantity = (existingItem?.quantity ?? 0) + dto.quantity;

    if (nextQuantity > variant.stock) {
      throw new BadRequestException('Insufficient stock for this variant');
    }

    const cart = await this.cartRepository.upsertItem(resolved.cart.id, dto.variantId, dto.quantity);
    this.logger.log(`Cart item added for ${actor.userId ?? 'guest'}`);
    return { cart, guestToken: resolved.guestToken };
  }

  async updateItem(
    actor: CartActor,
    variantId: string,
    dto: UpdateCartItemDto,
  ): Promise<{ cart: CartEntity; guestToken?: string }> {
    const resolved = await this.resolveCart(actor);
    const existingItem = await this.cartRepository.findItem(resolved.cart.id, variantId);
    if (!existingItem) {
      throw new NotFoundException('Cart item not found');
    }

    const variant = await this.productsService.findVariant(variantId);
    if (dto.quantity > variant.stock) {
      throw new BadRequestException('Insufficient stock for this variant');
    }

    const cart = await this.cartRepository.setItemQuantity(resolved.cart.id, variantId, dto.quantity);
    return { cart, guestToken: resolved.guestToken };
  }

  async removeItem(
    actor: CartActor,
    variantId: string,
  ): Promise<{ cart: CartEntity; guestToken?: string }> {
    const resolved = await this.resolveCart(actor);
    const existingItem = await this.cartRepository.findItem(resolved.cart.id, variantId);
    if (!existingItem) {
      throw new NotFoundException('Cart item not found');
    }
    const cart = await this.cartRepository.removeItem(resolved.cart.id, variantId);
    return { cart, guestToken: resolved.guestToken };
  }

  async clearCart(actor: CartActor): Promise<{ cart: CartEntity; guestToken?: string }> {
    const resolved = await this.resolveCart(actor);
    const cart = await this.cartRepository.clearItems(resolved.cart.id);
    return { cart, guestToken: resolved.guestToken };
  }
}
