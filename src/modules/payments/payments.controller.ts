import {
  Body,
  Controller,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Req,
} from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import type { Request } from 'express';
import { CurrentUser } from '@core/decorators/current-user.decorator';
import { Public } from '@core/decorators/public.decorator';
import type { RequestUser } from '@shared/types/api-response.types';
import { OrderResponseDto } from '@modules/orders/dto/order-response.dto';
import { InitializePaymentResponseDto } from './dto/payment-response.dto';
import { VerifyPaymentDto } from './dto/verify-payment.dto';
import { PaymentsService } from './payments.service';

@Controller()
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Post('orders/:id/pay')
  @HttpCode(HttpStatus.OK)
  async initialize(
    @Param('id') id: string,
    @CurrentUser() user: RequestUser,
  ): Promise<InitializePaymentResponseDto> {
    const result = await this.paymentsService.initialize(id, user);
    return new InitializePaymentResponseDto(result);
  }

  @Post('payments/verify')
  @HttpCode(HttpStatus.OK)
  async verify(
    @CurrentUser() user: RequestUser,
    @Body() dto: VerifyPaymentDto,
  ): Promise<OrderResponseDto> {
    const order = await this.paymentsService.verify(dto.reference, user);
    return new OrderResponseDto(order);
  }

  @Public()
  @Post('payments/webhook')
  @HttpCode(HttpStatus.OK)
  async webhook(
    @Req() req: RawBodyRequest<Request>,
    @Headers('x-paystack-signature') signature?: string,
  ): Promise<{ received: true }> {
    return this.paymentsService.handleWebhook(req.rawBody, signature);
  }
}
