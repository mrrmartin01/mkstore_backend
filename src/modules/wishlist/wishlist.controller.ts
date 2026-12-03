import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import { CurrentUser } from '@core/decorators/current-user.decorator';
import type { RequestUser } from '@shared/types/api-response.types';
import { AddWishlistItemDto } from './dto/add-wishlist-item.dto';
import { WishlistService, type WishlistItemView } from './wishlist.service';

@Controller('wishlist')
export class WishlistController {
  constructor(private readonly wishlistService: WishlistService) {}

  @Get()
  async list(@CurrentUser() user: RequestUser): Promise<WishlistItemView[]> {
    return this.wishlistService.list(user.id);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async add(
    @CurrentUser() user: RequestUser,
    @Body() dto: AddWishlistItemDto,
  ): Promise<WishlistItemView[]> {
    return this.wishlistService.add(user.id, dto.productId);
  }

  @Delete(':productId')
  async remove(
    @CurrentUser() user: RequestUser,
    @Param('productId') productId: string,
  ): Promise<WishlistItemView[]> {
    return this.wishlistService.remove(user.id, productId);
  }
}
