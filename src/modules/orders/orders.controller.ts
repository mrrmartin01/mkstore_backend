import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '@core/decorators/current-user.decorator';
import { Roles } from '@core/decorators/roles.decorator';
import { RolesGuard } from '@core/guards/roles.guard';
import { ORDER_MANAGE_ROLES, REFUND_ROLES } from '@shared/permissions/roles';
import type { RequestUser } from '@shared/types/api-response.types';
import type { PaginatedResult, PaginationQuery } from '@shared/types/pagination.types';
import { Public } from '@core/decorators/public.decorator';
import { CreateOrderDto } from './dto/create-order.dto';
import { GuestCheckoutDto } from './dto/guest-checkout.dto';
import { UpdateOrderStatusDto } from './dto/update-order-status.dto';
import { RecordRefundDto } from './dto/record-refund.dto';
import { OrderResponseDto } from './dto/order-response.dto';
import { OrdersService } from './orders.service';
import { readGuestToken } from '@shared/utils/guest-token.util';
import type { Request } from 'express';

@Controller('orders')
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async checkout(
    @CurrentUser() user: RequestUser,
    @Body() dto: CreateOrderDto,
  ): Promise<OrderResponseDto> {
    const order = await this.ordersService.checkout(user.id, dto, { userId: user.id });
    return new OrderResponseDto(order);
  }

  @Public()
  @Post('guest')
  @HttpCode(HttpStatus.CREATED)
  async guestCheckout(@Body() dto: GuestCheckoutDto, @Req() req: Request) {
    const result = await this.ordersService.guestCheckout(dto, readGuestToken(req));
    return {
      accessToken: result.accessToken,
      user: result.user,
      order: new OrderResponseDto(result.order),
    };
  }

  @Get()
  async findAll(
    @CurrentUser() user: RequestUser,
    @Query() query: Partial<PaginationQuery>,
  ): Promise<PaginatedResult<OrderResponseDto>> {
    const result = await this.ordersService.findAllForUser(user.id, user.role, query);
    return {
      items: result.items.map((o) => new OrderResponseDto(o)),
      pagination: result.pagination,
    };
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  async cancel(
    @Param('id') id: string,
    @CurrentUser() user: RequestUser,
  ): Promise<OrderResponseDto> {
    const order = await this.ordersService.cancel(id, user);
    return new OrderResponseDto(order);
  }

  @Post(':id/refund')
  @HttpCode(HttpStatus.OK)
  @UseGuards(RolesGuard)
  @Roles(...REFUND_ROLES)
  async recordRefund(
    @Param('id') id: string,
    @CurrentUser() user: RequestUser,
    @Body() dto: RecordRefundDto,
  ): Promise<OrderResponseDto> {
    const order = await this.ordersService.recordRefund(id, user, dto);
    return new OrderResponseDto(order);
  }

  @Get(':id')
  async findOne(
    @Param('id') id: string,
    @CurrentUser() user: RequestUser,
  ): Promise<OrderResponseDto> {
    const order = await this.ordersService.findOne(id, user.id, user.role);
    return new OrderResponseDto(order);
  }

  @Patch(':id/status')
  @UseGuards(RolesGuard)
  @Roles(...ORDER_MANAGE_ROLES)
  async updateStatus(
    @Param('id') id: string,
    @Body() dto: UpdateOrderStatusDto,
    @CurrentUser() user: RequestUser,
  ): Promise<OrderResponseDto> {
    const order = await this.ordersService.updateStatus(id, dto.status, user);
    return new OrderResponseDto(order);
  }
}
