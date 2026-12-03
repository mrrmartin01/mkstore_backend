import 'dotenv/config';
import { defineConfig, env } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'bun prisma/seed.ts',
  },

  datasource: {
    // Prefer direct URL for CLI migrate/generate against Neon; app runtime still uses DATABASE_URL.
    url: process.env.DIRECT_DATABASE_URL || env('DATABASE_URL'),
  },
});

