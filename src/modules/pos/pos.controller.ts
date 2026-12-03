import { Body, Controller, Get, HttpCode, HttpStatus, Post, UseGuards } from '@nestjs/common';
import { CurrentUser } from '@core/decorators/current-user.decorator';
import { Roles } from '@core/decorators/roles.decorator';
import { RolesGuard } from '@core/guards/roles.guard';
import { ORDER_MANAGE_ROLES } from '@shared/permissions/roles';
import type { RequestUser } from '@shared/types/api-response.types';
import { OrderResponseDto } from '@modules/orders/dto/order-response.dto';
import { CreatePosSaleDto } from './dto/create-pos-sale.dto';
import { PosService, type PosCatalogueItem } from './pos.service';

@Controller('pos')
export class PosController {
  constructor(private readonly posService: PosService) {}

  @Get('catalogue')
  @UseGuards(RolesGuard)
  @Roles(...ORDER_MANAGE_ROLES)
  async catalogue(): Promise<PosCatalogueItem[]> {
    return this.posService.catalogue();
  }

  @Post('sales')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(RolesGuard)
  @Roles(...ORDER_MANAGE_ROLES)
  async createSale(
    @CurrentUser() user: RequestUser,
    @Body() dto: CreatePosSaleDto,
  ): Promise<OrderResponseDto> {
    const order = await this.posService.createSale(user, dto);
    return new OrderResponseDto(order);
  }
}
