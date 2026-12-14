#!/bin/sh
# Run migrations on deploy. Neon's Vercel integration provides DATABASE_URL_UNPOOLED (direct
# connection), which migrations need; otherwise use DATABASE_URL (or .env locally).
set -e
if [ -n "$DATABASE_URL_UNPOOLED" ]; then export DATABASE_URL="$DATABASE_URL_UNPOOLED"; fi
exec npx prisma migrate deploy
