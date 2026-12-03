#!/bin/sh
set -e

# Pastikan folder public/uploads ada dan dimiliki oleh nextjs:nodejs (UID/GID 1001)
mkdir -p /app/public/uploads
chown -R nextjs:nodejs /app/public/uploads
chmod -R 775 /app/public/uploads

if [ -n "$DATABASE_URL" ]; then
  MAX_RETRIES=30
  COUNT=0
  
  until node -e "
    const { PrismaClient } = require('@prisma/client');
    const prisma = new PrismaClient();
    prisma.\$queryRaw\`SELECT 1\`
      .then(() => process.exit(0))
      .catch(() => process.exit(1));
  " >/dev/null 2>&1; do
    COUNT=$((COUNT + 1))
    if [ $COUNT -ge $MAX_RETRIES ]; then
      break
    fi
    sleep 2
  done

  if [ $COUNT -lt $MAX_RETRIES ]; then
    if [ "$AUTO_MIGRATE" != "false" ]; then
      echo "[schema] menjalankan migrate deploy..."
      npx prisma migrate deploy || echo "[schema] migrate deploy gagal, lanjut db push."
      echo "[schema] menyelaraskan skema (db push)..."
      npx prisma db push --skip-generate || echo "[schema] db push gagal, lanjut ensure-schema."
    fi

    # Jaring pengaman: pastikan kolom yang belum punya file migrasi tetap dibuat.
    if [ -f "./prisma/ensure-schema.sql" ]; then
      echo "[schema] memastikan kolom wajib ada..."
      npx prisma db execute --file ./prisma/ensure-schema.sql --schema ./prisma/schema.prisma || echo "[schema] ensure-schema gagal."
    fi

    if [ "$AUTO_SEED" = "true" ]; then
      if [ -f "./prisma/seed.js" ]; then
        node ./prisma/seed.js || true
      elif [ -f "./prisma/seed.ts" ]; then
        npx tsx ./prisma/seed.ts || true
      fi
    fi
  fi
fi

if [ "$(id -u)" = "0" ]; then
  exec su-exec nextjs "$@"
else
  exec "$@"
fi
