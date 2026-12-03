import { Exclude, Expose } from 'class-transformer';
import type { PaymentAttemptStatus, PaymentProvider } from '@prisma/client';
import type { PaymentAttemptEntity } from '../entities/payment-attempt.entity';

@Exclude()
export class PaymentAttemptResponseDto {
  @Expose() id!: string;
  @Expose() orderId!: string;
  @Expose() provider!: PaymentProvider;
  @Expose() reference!: string;
  @Expose() authorizationUrl!: string | null;
  @Expose() amount!: number;
  @Expose() currency!: string;
  @Expose() status!: PaymentAttemptStatus;
  @Expose() channel!: string | null;
  @Expose() createdAt!: Date;
  @Expose() paidAt!: Date | null;

  constructor(attempt: PaymentAttemptEntity) {
    Object.assign(this, {
      id: attempt.id,
      orderId: attempt.orderId,
      provider: attempt.provider,
      reference: attempt.reference,
      authorizationUrl: attempt.authorizationUrl,
      amount: attempt.amount,
      currency: attempt.currency,
      status: attempt.status,
      channel: attempt.channel,
      createdAt: attempt.createdAt,
      paidAt: attempt.paidAt,
    });
  }
}
