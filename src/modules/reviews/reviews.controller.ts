import { Body, Controller, Get, HttpCode, HttpStatus, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { Public } from '@core/decorators/public.decorator';
import { CurrentUser } from '@core/decorators/current-user.decorator';
import { Roles } from '@core/decorators/roles.decorator';
import { RolesGuard } from '@core/guards/roles.guard';
import { Role } from '@prisma/client';
import type { RequestUser } from '@shared/types/api-response.types';
import { CreateReviewDto } from './dto/create-review.dto';
import { ReviewsService, type ReviewView } from './reviews.service';

@Controller()
export class ReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @Public()
  @Get('products/:productId/reviews')
  async listPublished(@Param('productId') productId: string): Promise<ReviewView[]> {
    return this.reviewsService.listPublished(productId);
  }

  @Post('products/:productId/reviews')
  @HttpCode(HttpStatus.CREATED)
  async create(
    @Param('productId') productId: string,
    @CurrentUser() user: RequestUser,
    @Body() dto: CreateReviewDto,
  ): Promise<ReviewView> {
    return this.reviewsService.create(user.id, productId, dto.rating, dto.body);
  }

  @Patch('reviews/:id/hide')
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  async hide(@Param('id') id: string): Promise<ReviewView> {
    return this.reviewsService.hide(id);
  }
}
