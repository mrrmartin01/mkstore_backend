import { registerAs } from '@nestjs/config';
import { z } from 'zod';

const SmtpEnvSchema = z.object({
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  SMTP_FROM: z.string().optional(),
  SMTP_SECURE: z
    .enum(['true', 'false'])
    .optional()
    .transform((value) => value === 'true'),
});

export const smtpConfig = registerAs('smtp', () => {
  const result = SmtpEnvSchema.safeParse(process.env);
  if (!result.success) {
    throw new Error(`SMTP config validation failed:\n${result.error.toString()}`);
  }
  const env = result.data;
  return {
    host: env.SMTP_HOST ?? '',
    port: env.SMTP_PORT,
    user: env.SMTP_USER ?? '',
    pass: env.SMTP_PASS ?? '',
    from: env.SMTP_FROM ?? env.SMTP_USER ?? 'MK Store <noreply@localhost>',
    secure: env.SMTP_SECURE ?? env.SMTP_PORT === 465,
    enabled: Boolean(env.SMTP_HOST),
  };
});

export type SmtpConfig = ReturnType<typeof smtpConfig>;
