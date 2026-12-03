import { config } from 'dotenv';
import { writeFileSync } from 'node:fs';
import { hostname } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

config({ path: '.env.test', override: true, quiet: true });
import { ValidationPipe, VersioningType } from '@nestjs/common';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Server } from 'node:net';
import { Role } from '@prisma/client';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/database/prisma/prisma.service';
import { PaystackClient } from '../src/modules/payments/paystack.client';
import { hashPassword } from '../src/shared/utils/hash.util';

type Sample = { name: string; times: number[] };

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[idx] ?? 0;
}

async function time(fn: () => Promise<unknown>, n: number): Promise<number[]> {
  const times: number[] = [];
  for (let i = 0; i < n; i += 1) {
    const start = performance.now();
    await fn();
    times.push(performance.now() - start);
  }
  return times.sort((a, b) => a - b);
}

async function json(base: string, path: string, init?: RequestInit) {
  const response = await fetch(`${base}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
  });
  if (!response.ok) {
    throw new Error(`${path} ${response.status}`);
  }
  return response.json() as Promise<{ data: Record<string, unknown> }>;
}

async function main(): Promise<void> {
  process.env.NODE_ENV = 'test';
  process.env.LOG_LEVEL = 'fatal';
  process.env.PAYSTACK_SECRET_KEY = process.env.PAYSTACK_SECRET_KEY || 'sk_test_perf';
  process.env.FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:8080';

  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  })
    .overrideProvider(PaystackClient)
    .useValue({
      initialize: async (input: { reference: string }) => ({
        reference: input.reference,
        authorizationUrl: 'https://checkout.paystack.com/perf',
        accessCode: 'perf',
      }),
      verify: async (reference: string) => ({
        reference,
        status: 'success',
        amount: 0,
        currency: 'GHS',
        id: '1',
        channel: 'card',
      }),
      refund: async (reference: string) => ({ reference, alreadyRefunded: false }),
    })
    .compile();

  const app: INestApplication = moduleRef.createNestApplication({ rawBody: true });
  app.setGlobalPrefix('api');
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, transform: true, transformOptions: { enableImplicitConversion: true } }),
  );

  const prisma = moduleRef.get(PrismaService);
  const email = 'perf@e2e.test';
  await prisma.user.deleteMany({ where: { email } });
  const password = await hashPassword('Password1!');
  await prisma.user.create({
    data: {
      email,
      password,
      firstName: 'Perf',
      lastName: 'Runner',
      role: Role.ADMIN,
    },
  });

  const category =
    (await prisma.productCategory.findFirst({ where: { name: { contains: 'E2E' } } })) ??
    (await prisma.productCategory.create({ data: { name: 'E2E Perf', isActive: true } }));
  let product = await prisma.product.findFirst({
    where: { name: 'E2E Perf Tee' },
    include: { variants: true },
  });
  if (!product) {
    product = await prisma.product.create({
      data: {
        name: 'E2E Perf Tee',
        categoryId: category.id,
        isActive: true,
        variants: {
          create: { sku: `E2E-PERF-${Date.now()}`, price: 25, stock: 5000, color: 'Blue', size: 'M' },
        },
      },
      include: { variants: true },
    });
  }

  await app.init();
  await app.listen(0);
  const address = (app.getHttpServer() as Server).address();
  if (!address || typeof address === 'string') throw new Error('No bind');
  const base = `http://127.0.0.1:${address.port}/api/v1`;

  const login = await json(base, '/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password: 'Password1!' }),
  });
  const token = String(login.data.accessToken);
  const auth = { Authorization: `Bearer ${token}` };
  const variantId = product.variants[0]?.id;
  if (!variantId) throw new Error('Missing variant');

  const productCount = await prisma.product.count();
  const variantCount = await prisma.productVariant.count();
  const loops = 40;

  const samples: Sample[] = [];
  samples.push({
    name: 'GET /products (catalogue)',
    times: await time(() => json(base, '/products?limit=20'), loops),
  });
  samples.push({
    name: 'GET /products?search=Perf',
    times: await time(() => json(base, '/products?search=Perf&limit=20'), loops),
  });
  samples.push({
    name: 'POST /cart/items + POST /orders (checkout)',
    times: await time(async () => {
      await json(base, '/cart/items', {
        method: 'POST',
        headers: auth,
        body: JSON.stringify({ variantId, quantity: 1 }),
      });
      await json(base, '/orders', {
        method: 'POST',
        headers: auth,
        body: JSON.stringify({
          shippingName: 'Perf',
          shippingAddress: '1 Perf Street',
          shippingCity: 'Accra',
        }),
      });
    }, 20),
  });
  samples.push({
    name: 'GET /pos/catalogue + POST /pos/sales',
    times: await time(async () => {
      await json(base, '/pos/catalogue', { headers: auth });
      await json(base, '/pos/sales', {
        method: 'POST',
        headers: auth,
        body: JSON.stringify({
          items: [{ variantId, quantity: 1 }],
          paymentMethod: 'CASH',
          clientSaleId: `perf-${Date.now()}-${Math.random()}`,
        }),
      });
    }, 20),
  });

  const lines = [
    '# MK Store performance',
    '',
    `**Date:** ${new Date().toISOString()}`,
    `**Machine:** ${hostname()} (${process.platform} ${process.arch}, Node ${process.version})`,
    `**Dataset:** ${productCount} products, ${variantCount} variants (test database)`,
    `**API:** ephemeral Nest test server, same stack as e2e`,
    '',
    '| Endpoint | n | p50 (ms) | p95 (ms) | max (ms) |',
    '|---|---:|---:|---:|---:|',
    ...samples.map((sample) => {
      const p50 = percentile(sample.times, 50).toFixed(1);
      const p95 = percentile(sample.times, 95).toFixed(1);
      const max = (sample.times[sample.times.length - 1] ?? 0).toFixed(1);
      return `| ${sample.name} | ${sample.times.length} | ${p50} | ${p95} | ${max} |`;
    }),
    '',
    'No SLA is claimed unless a p95 in this table is under the stated budget.',
    '',
  ];

  const out = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'MK-Store-PERF.md');
  writeFileSync(out, lines.join('\n'));
  await app.close();
  // eslint-disable-next-line no-console
  console.log(`Wrote ${out}`);
}

main().catch((error) => {
  // eslint-disable-next-line no-console
  console.error(error);
  process.exit(1);
});
