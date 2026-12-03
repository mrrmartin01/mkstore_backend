import { Module } from '@nestjs/common';
import { OrdersModule } from '@modules/orders/orders.module';
import { PaystackClient } from './paystack.client';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';

@Module({
  imports: [OrdersModule],
  controllers: [PaymentsController],
  providers: [PaymentsService, PaystackClient],
  exports: [PaymentsService],
})
export class PaymentsModule {}
