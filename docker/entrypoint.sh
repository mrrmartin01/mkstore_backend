#!/bin/sh
set -e

echo "Applying database migrations..."
# Neon direct hosts are often IPv6-only; Render is IPv4-only → P1001 on DIRECT_DATABASE_URL.
# Neon poolers are IPv4-reachable but don't support session advisory locks → P1002.
# Strategy: try direct first; on failure use pooled DATABASE_URL with advisory lock disabled.
if [ -n "${DIRECT_DATABASE_URL:-}" ]; then
  if DATABASE_URL="$DIRECT_DATABASE_URL" bunx prisma migrate deploy; then
    echo "Migrations applied via DIRECT_DATABASE_URL."
  else
    echo "Direct DB unreachable from this host; falling back to pooled DATABASE_URL."
    PRISMA_SCHEMA_DISABLE_ADVISORY_LOCK=1 bunx prisma migrate deploy
  fi
else
  PRISMA_SCHEMA_DISABLE_ADVISORY_LOCK=1 bunx prisma migrate deploy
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
