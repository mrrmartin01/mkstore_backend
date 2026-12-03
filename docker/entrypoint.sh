#!/bin/sh
set -e

echo "Applying database migrations..."
# Neon pooler (PgBouncer) does not support Prisma migrate advisory locks.
# Prefer a direct (non-pooler) URL when provided.
if [ -n "${DIRECT_DATABASE_URL:-}" ]; then
  DATABASE_URL="$DIRECT_DATABASE_URL" bunx prisma migrate deploy
else
  bunx prisma migrate deploy
fi

echo "Starting MK Store API..."
if [ -f dist/main.js ]; then
  exec bun dist/main.js
elif [ -f dist/src/main.js ]; then
  exec bun dist/src/main.js
fi

echo "Build output missing (expected dist/main.js)."
ls -la dist 2>/dev/null || true
exit 1
