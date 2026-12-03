import { Module } from '@nestjs/common';
import { CartModule } from '@modules/cart/cart.module';
import { SettingsModule } from '@modules/settings/settings.module';
import { PromotionsModule } from '@modules/promotions/promotions.module';
import { UsersModule } from '@modules/users/users.module';
import { AuthModule } from '@modules/auth/auth.module';
import { NotificationsModule } from '@modules/notifications/notifications.module';
import { PaystackClient } from '@modules/payments/paystack.client';
import { OrdersController } from './orders.controller';
import { OrdersService } from './orders.service';
import { OrdersRepository } from './repositories/orders.repository';

@Module({
  imports: [
    CartModule,
    SettingsModule,
    PromotionsModule,
    UsersModule,
    AuthModule,
    NotificationsModule,
  ],
  controllers: [OrdersController],
  providers: [OrdersService, OrdersRepository, PaystackClient],
  exports: [OrdersService, OrdersRepository],
})
export class OrdersModule {}
