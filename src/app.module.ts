import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import { LoggerModule } from 'nestjs-pino';
import { CoreModule } from '@core/core.module';
import { PrismaModule } from '@database/prisma/prisma.module';
import { AuthModule } from '@modules/auth/auth.module';
import { UsersModule } from '@modules/users/users.module';
import { ProductsModule } from '@modules/products/products.module';
import { CategoriesModule } from '@modules/categories/categories.module';
import { CartModule } from '@modules/cart/cart.module';
import { OrdersModule } from '@modules/orders/orders.module';
import { PaymentsModule } from '@modules/payments/payments.module';
import { PosModule } from '@modules/pos/pos.module';
import { ReportsModule } from '@modules/reports/reports.module';
import { SettingsModule } from '@modules/settings/settings.module';
import { PromotionsModule } from '@modules/promotions/promotions.module';
import { WishlistModule } from '@modules/wishlist/wishlist.module';
import { ReviewsModule } from '@modules/reviews/reviews.module';
import { MailerModule } from '@modules/mailer/mailer.module';
import { UploadsModule } from '@modules/uploads/uploads.module';
import { NotificationsModule } from '@modules/notifications/notifications.module';
import { ReturnsModule } from '@modules/returns/returns.module';
import { SharedModule } from '@shared/shared.module';
import { appConfig } from '@shared/config/app.config';
import { cloudinaryConfig } from '@shared/config/cloudinary.config';
import { databaseConfig } from '@shared/config/database.config';
import { jwtConfig } from '@shared/config/jwt.config';
import { paystackConfig } from '@shared/config/paystack.config';
import { smtpConfig } from '@shared/config/smtp.config';

@Module({
  imports: [
    // Config - loaded first; all other modules can inject ConfigService
    ConfigModule.forRoot({
      isGlobal: true,
      load: [appConfig, databaseConfig, jwtConfig, paystackConfig, smtpConfig, cloudinaryConfig],
      cache: true,
    }),

    // Structured logging - pino-http auto-instruments every request
    LoggerModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        pinoHttp: {
          level: config.get<string>('app.logLevel', 'info'),
          transport:
            config.get<string>('app.nodeEnv') !== 'production'
              ? { target: 'pino-pretty', options: { colorize: true, singleLine: true } }
              : undefined,
          autoLogging: true,
          quietReqLogger: true,
          serializers: {
            req: (req: { method: string; url: string; headers: Record<string, string> }) => ({
              method: req.method,
              url: req.url,
              correlationId: req.headers['x-correlation-id'],
            }),
            res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
          },
          redact: {
            paths: ['req.headers.authorization', 'req.body.password'],
            censor: '[REDACTED]',
          },
        },
      }),
    }),

    // Rate limiting - ThrottlerGuard applied globally via CoreModule
    ThrottlerModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        throttlers: [
          {
            ttl: config.get<number>('app.throttle.ttl', 60) * 1000,
            limit: config.get<number>('app.throttle.limit', 100),
          },
        ],
      }),
    }),

    // Infrastructure
    PrismaModule,
    SharedModule,
    CoreModule,

    // Feature modules
    AuthModule,
    UsersModule,
    CategoriesModule,
    ProductsModule,
    CartModule,
    OrdersModule,
    PaymentsModule,
    PosModule,
    ReportsModule,
    SettingsModule,
    PromotionsModule,
    WishlistModule,
    ReviewsModule,
    MailerModule,
    UploadsModule,
    NotificationsModule,
    ReturnsModule,
  ],
})
export class AppModule {}
