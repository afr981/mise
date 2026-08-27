# Mise — imagen para Easypanel (Next.js standalone + Prisma 7)
# Al arrancar aplica las migraciones pendientes y levanta el server.

FROM node:24-alpine AS base

# ── Dependencias ────────────────────────────────────────────────────
FROM base AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

# ── Build ───────────────────────────────────────────────────────────
FROM base AS builder
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
# prisma.config.ts exige DATABASE_URL para cargar; en build no se usa la base.
ENV DATABASE_URL="postgresql://build:build@localhost:5432/build"
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npx prisma generate && npm run build

# ── CLI de Prisma con TODAS sus dependencias (para migrate deploy) ──
FROM base AS prisma-cli
WORKDIR /cli
RUN npm init -y >/dev/null 2>&1 && npm install --omit=dev prisma@7.10.0 dotenv@17

# ── Runtime ─────────────────────────────────────────────────────────
FROM base AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0 \
    PORT=3000

RUN addgroup -S mise && adduser -S mise -G mise

# Primero el CLI de Prisma; después el standalone pisa lo que comparte
# (así el runtime de la app queda exactamente con lo trazado por Next).
COPY --from=prisma-cli /cli/node_modules ./node_modules
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public

# Esquema y migraciones para el arranque
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/prisma.config.ts ./prisma.config.ts

# Fotos de tickets: montar un volumen persistente acá
RUN mkdir -p /app/storage/receipts && chown -R mise:mise /app/storage /app/prisma
USER mise

EXPOSE 3000
CMD ["sh", "-c", "node node_modules/prisma/build/index.js migrate deploy && node server.js"]
