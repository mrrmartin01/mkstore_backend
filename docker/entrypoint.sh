#!/bin/sh
set -e

echo "Applying database migrations..."
bunx prisma migrate deploy

echo "Starting MK Store API..."
if [ -f dist/main.js ]; then
  exec bun dist/main.js
elif [ -f dist/src/main.js ]; then
  exec bun dist/src/main.js
fi

echo "Build output missing (expected dist/main.js)."
ls -la dist 2>/dev/null || true
exit 1
