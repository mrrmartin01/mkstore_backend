import { Exclude, Expose, Type } from 'class-transformer';
import { OrderResponseDto } from '@modules/orders/dto/order-response.dto';
import type { OrderEntity } from '@modules/orders/entities/order.entity';

@Exclude()
export class InitializePaymentResponseDto {
  @Expose() reference!: string;
  @Expose() authorizationUrl!: string;
  @Expose() accessCode!: string;

  @Expose()
  @Type(() => OrderResponseDto)
  order!: OrderResponseDto;

  constructor(params: {
    reference: string;
    authorizationUrl: string;
    accessCode: string;
    order: OrderEntity;
  }) {
    this.reference = params.reference;
    this.authorizationUrl = params.authorizationUrl;
    this.accessCode = params.accessCode;
    this.order = new OrderResponseDto(params.order);
  }
}
