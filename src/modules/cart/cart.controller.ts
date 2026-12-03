import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { Public } from '@core/decorators/public.decorator';
import { CurrentUser } from '@core/decorators/current-user.decorator';
import type { RequestUser } from '@shared/types/api-response.types';
import { readGuestToken, writeGuestCookie } from '@shared/utils/guest-token.util';
import { AddCartItemDto } from './dto/add-cart-item.dto';
import { UpdateCartItemDto } from './dto/update-cart-item.dto';
import { CartResponseDto } from './dto/cart-response.dto';
import { CartService, type CartActor } from './cart.service';
import type { CartEntity } from './entities/cart.entity';

@Controller('cart')
export class CartController {
  constructor(private readonly cartService: CartService) {}

  @Public()
  @Get()
  async getCart(
    @CurrentUser() user: RequestUser | undefined,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<CartResponseDto> {
    return this.respond(res, await this.cartService.getCart(this.actor(user, req)));
  }

  @Public()
  @Post('items')
  @HttpCode(HttpStatus.CREATED)
  async addItem(
    @CurrentUser() user: RequestUser | undefined,
    @Body() dto: AddCartItemDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<CartResponseDto> {
    return this.respond(res, await this.cartService.addItem(this.actor(user, req), dto));
  }

  @Public()
  @Patch('items/:variantId')
  async updateItem(
    @CurrentUser() user: RequestUser | undefined,
    @Param('variantId') variantId: string,
    @Body() dto: UpdateCartItemDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<CartResponseDto> {
    return this.respond(
      res,
      await this.cartService.updateItem(this.actor(user, req), variantId, dto),
    );
  }

  @Public()
  @Delete('items/:variantId')
  async removeItem(
    @CurrentUser() user: RequestUser | undefined,
    @Param('variantId') variantId: string,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<CartResponseDto> {
    return this.respond(
      res,
      await this.cartService.removeItem(this.actor(user, req), variantId),
    );
  }

  @Public()
  @Delete()
  @HttpCode(HttpStatus.NO_CONTENT)
  async clearCart(
    @CurrentUser() user: RequestUser | undefined,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    const result = await this.cartService.clearCart(this.actor(user, req));
    if (result.guestToken) writeGuestCookie(res, result.guestToken);
  }

  private actor(user: RequestUser | undefined, req: Request): CartActor {
    return { userId: user?.id, guestToken: readGuestToken(req) };
  }

  private respond(
    res: Response,
    result: { cart: CartEntity; guestToken?: string },
  ): CartResponseDto {
    if (result.guestToken) writeGuestCookie(res, result.guestToken);
    return new CartResponseDto(result.cart);
  }
}
