import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export type PaystackInitializeInput = {
  email: string;
  amountMinor: number;
  currency: string;
  reference: string;
  callbackUrl: string;
};

export type PaystackInitializeResult = {
  reference: string;
  authorizationUrl: string;
  accessCode: string;
};

export type PaystackVerifyResult = {
  reference: string;
  status: string;
  amount: number;
  currency: string;
  id: string | null;
  channel: string | null;
};

type PaystackEnvelope<T> = {
  status: boolean;
  message: string;
  data: T;
};

@Injectable()
export class PaystackClient {
  private readonly baseUrl = 'https://api.paystack.co';

  constructor(private readonly config: ConfigService) {}

  private secretKey(): string {
    const key = this.config.get<string>('paystack.secretKey', '');
    if (!key) {
      throw new ServiceUnavailableException('Paystack is not configured');
    }
    return key;
  }

  async initialize(input: PaystackInitializeInput): Promise<PaystackInitializeResult> {
    const payload = await this.request<PaystackEnvelope<{
      authorization_url: string;
      access_code: string;
      reference: string;
    }>>('/transaction/initialize', {
      method: 'POST',
      body: JSON.stringify({
        email: input.email,
        amount: String(input.amountMinor),
        currency: input.currency,
        reference: input.reference,
        callback_url: input.callbackUrl,
        channels: ['card', 'mobile_money'],
        metadata: { cancel_action: input.callbackUrl },
      }),
    });

    if (!payload.status || !payload.data?.authorization_url) {
      throw new ServiceUnavailableException(payload.message || 'Paystack initialize failed');
    }

    return {
      reference: payload.data.reference,
      authorizationUrl: payload.data.authorization_url,
      accessCode: payload.data.access_code,
    };
  }

  async refund(
    reference: string,
    amountMinor?: number,
  ): Promise<{ reference: string; alreadyRefunded: boolean }> {
    try {
      const payload = await this.request<PaystackEnvelope<{
        transaction?: { reference?: string };
        status?: string;
      }>>('/refund', {
        method: 'POST',
        body: JSON.stringify({
          transaction: reference,
          ...(amountMinor != null ? { amount: amountMinor } : {}),
        }),
      });

      if (!payload.status) {
        if (/already|refunded/i.test(payload.message ?? '')) {
          return { reference, alreadyRefunded: true };
        }
        throw new ServiceUnavailableException(payload.message || 'Paystack refund failed');
      }

      return {
        reference: payload.data?.transaction?.reference ?? reference,
        alreadyRefunded: false,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      if (/already|refunded/i.test(message)) {
        return { reference, alreadyRefunded: true };
      }
      throw error;
    }
  }

  async verify(reference: string): Promise<PaystackVerifyResult> {
    const payload = await this.request<PaystackEnvelope<{
      status: string;
      amount: number;
      currency: string;
      id: number | string;
      reference: string;
      channel?: string;
    }>>(`/transaction/verify/${encodeURIComponent(reference)}`, {
      method: 'GET',
    });

    if (!payload.status || !payload.data) {
      throw new ServiceUnavailableException(payload.message || 'Paystack verify failed');
    }

    return {
      reference: payload.data.reference,
      status: payload.data.status,
      amount: Number(payload.data.amount),
      currency: payload.data.currency,
      id: payload.data.id == null ? null : String(payload.data.id),
      channel: payload.data.channel ?? null,
    };
  }

  private async request<T>(path: string, init: RequestInit): Promise<T> {
    const response = await fetch(`${this.baseUrl}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${this.secretKey()}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...(init.headers ?? {}),
      },
    });

    const body = (await response.json()) as T & { message?: string };
    if (!response.ok) {
      throw new ServiceUnavailableException(body.message || 'Paystack request failed');
    }
    return body;
  }
}
