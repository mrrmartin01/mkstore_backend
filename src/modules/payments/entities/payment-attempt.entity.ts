import { Exclude, Expose } from 'class-transformer';
import type {
  PaymentAttempt as PrismaPaymentAttempt,
  PaymentAttemptStatus,
  PaymentProvider,
} from '@prisma/client';
import { toMoneyNumber } from '@shared/utils/money.util';

@Exclude()
export class PaymentAttemptEntity {
  @Expose() id!: string;
  @Expose() orderId!: string;
  @Expose() provider!: PaymentProvider;
  @Expose() reference!: string;
  @Expose() accessCode!: string | null;
  @Expose() authorizationUrl!: string | null;
  @Expose() amount!: number;
  @Expose() amountMinor!: number;
  @Expose() currency!: string;
  @Expose() status!: PaymentAttemptStatus;
  @Expose() channel!: string | null;
  @Expose() providerTransactionId!: string | null;
  @Expose() paidAt!: Date | null;
  @Expose() failureReason!: string | null;
  @Expose() createdAt!: Date;
  @Expose() updatedAt!: Date;

  constructor(partial: PrismaPaymentAttempt) {
    Object.assign(this, {
      id: partial.id,
      orderId: partial.orderId,
      provider: partial.provider,
      reference: partial.reference,
      accessCode: partial.accessCode,
      authorizationUrl: partial.authorizationUrl,
      amount: toMoneyNumber(partial.amount),
      amountMinor: partial.amountMinor,
      currency: partial.currency,
      status: partial.status,
      channel: partial.channel,
      providerTransactionId: partial.providerTransactionId,
      paidAt: partial.paidAt,
      failureReason: partial.failureReason,
      createdAt: partial.createdAt,
      updatedAt: partial.updatedAt,
    });
  }
}
