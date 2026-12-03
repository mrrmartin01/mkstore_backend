import 'dotenv/config';
import { defineConfig, env } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'bun prisma/seed.ts',
  },

  datasource: {
    // Render entrypoint overrides DATABASE_URL with DIRECT_DATABASE_URL for migrate only.
    url: env('DATABASE_URL'),
  },
});


