import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { CurrentUser } from '@core/decorators/current-user.decorator';
import { Roles } from '@core/decorators/roles.decorator';
import { RolesGuard } from '@core/guards/roles.guard';
import { CATALOGUE_WRITE_ROLES, REFUND_ROLES } from '@shared/permissions/roles';
import type { RequestUser } from '@shared/types/api-response.types';
import { CreateCustomerReturnDto } from './dto/create-customer-return.dto';
import { CreateStoreReturnDto } from './dto/create-store-return.dto';
import { ReviewReturnDto } from './dto/review-return.dto';
import { ReturnsService, type GoodsReturnView } from './returns.service';

@Controller('returns')
export class ReturnsController {
  constructor(private readonly returnsService: ReturnsService) {}

  @Get()
  async list(@CurrentUser() user: RequestUser): Promise<GoodsReturnView[]> {
    return this.returnsService.listForUser(user);
  }

  @Post('customer')
  @HttpCode(HttpStatus.CREATED)
  async createCustomer(
    @CurrentUser() user: RequestUser,
    @Body() dto: CreateCustomerReturnDto,
  ): Promise<GoodsReturnView> {
    return this.returnsService.createCustomerReturn(user, dto);
  }

  @Post('store')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(RolesGuard)
  @Roles(...CATALOGUE_WRITE_ROLES, Role.CASHIER)
  async createStore(
    @CurrentUser() user: RequestUser,
    @Body() dto: CreateStoreReturnDto,
  ): Promise<GoodsReturnView> {
    return this.returnsService.createStoreReturn(user, dto);
  }

  @Post(':id/review')
  @HttpCode(HttpStatus.OK)
  @UseGuards(RolesGuard)
  @Roles(...REFUND_ROLES)
  async review(
    @Param('id') id: string,
    @CurrentUser() user: RequestUser,
    @Body() dto: ReviewReturnDto,
  ): Promise<GoodsReturnView> {
    return this.returnsService.review(id, user, dto);
  }
}
