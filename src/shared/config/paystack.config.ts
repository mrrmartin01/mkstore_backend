import { registerAs } from '@nestjs/config';
import { z } from 'zod';

const PaystackEnvSchema = z.object({
  PAYSTACK_SECRET_KEY: z.string().optional(),
  PAYSTACK_PUBLIC_KEY: z.string().optional(),
  PAYSTACK_CURRENCY: z.string().default('GHS'),
  FRONTEND_URL: z.string().url().default('http://localhost:8080'),
});

export const paystackConfig = registerAs('paystack', () => {
  const result = PaystackEnvSchema.safeParse(process.env);
  if (!result.success) {
    throw new Error(`Paystack config validation failed:\n${result.error.toString()}`);
  }
  const env = result.data;
  return {
    secretKey: env.PAYSTACK_SECRET_KEY ?? '',
    publicKey: env.PAYSTACK_PUBLIC_KEY ?? '',
    currency: env.PAYSTACK_CURRENCY,
    frontendUrl: env.FRONTEND_URL,
    enabled: Boolean(env.PAYSTACK_SECRET_KEY),
  };
});

export type PaystackConfig = ReturnType<typeof paystackConfig>;
