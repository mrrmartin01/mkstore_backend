import { Module } from '@nestjs/common';
import { OrdersModule } from '@modules/orders/orders.module';
import { NotificationsModule } from '@modules/notifications/notifications.module';
import { PaystackClient } from './paystack.client';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';

@Module({
  imports: [OrdersModule, NotificationsModule],
  controllers: [PaymentsController],
  providers: [PaymentsService, PaystackClient],
  exports: [PaymentsService],
})
export class PaymentsModule {}
