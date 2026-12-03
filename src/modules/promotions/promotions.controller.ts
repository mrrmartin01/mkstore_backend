import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, UseGuards } from '@nestjs/common';
import { CurrentUser } from '@core/decorators/current-user.decorator';
import { Roles } from '@core/decorators/roles.decorator';
import { RolesGuard } from '@core/guards/roles.guard';
import { Role } from '@prisma/client';
import type { RequestUser } from '@shared/types/api-response.types';
import { CreatePromotionDto } from './dto/create-promotion.dto';
import { PromotionsService, type PromotionView } from './promotions.service';

@Controller('promos')
export class PromotionsController {
  constructor(private readonly promotionsService: PromotionsService) {}

  @Get()
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN, Role.SALES_MANAGER)
  async findAll(): Promise<PromotionView[]> {
    return this.promotionsService.findAll();
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN, Role.SALES_MANAGER)
  async create(
    @CurrentUser() user: RequestUser,
    @Body() dto: CreatePromotionDto,
  ): Promise<PromotionView> {
    return this.promotionsService.create(dto, user);
  }

  @Post(':id/approve')
  @HttpCode(HttpStatus.OK)
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  async approve(
    @Param('id') id: string,
    @CurrentUser() user: RequestUser,
  ): Promise<PromotionView> {
    return this.promotionsService.approve(id, user);
  }

  @Post(':id/reject')
  @HttpCode(HttpStatus.OK)
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  async reject(
    @Param('id') id: string,
    @CurrentUser() user: RequestUser,
  ): Promise<PromotionView> {
    return this.promotionsService.reject(id, user);
  }
}
