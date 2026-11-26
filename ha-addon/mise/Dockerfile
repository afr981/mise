FROM node:24-alpine AS source

ARG MISE_SOURCE_TAG=ha-0.1.0
ADD https://codeload.github.com/afr981/mise/tar.gz/refs/tags/${MISE_SOURCE_TAG}.tar.gz /tmp/mise-src.tar.gz

RUN mkdir -p /src && tar -xzf /tmp/mise-src.tar.gz -C /src --strip-components=1
WORKDIR /src

ENV NEXT_TELEMETRY_DISABLED=1
ENV DO_NOT_TRACK=1
ENV NPM_CONFIG_UPDATE_NOTIFIER=0
ENV DATABASE_URL="postgresql://build:build@localhost:5432/build"

RUN npm ci && npx prisma generate && npm run build

FROM node:24-alpine AS prisma-cli

WORKDIR /cli
ENV DO_NOT_TRACK=1
ENV NPM_CONFIG_UPDATE_NOTIFIER=0
RUN npm init -y >/dev/null 2>&1 && npm install --omit=dev prisma@7.10.0 dotenv@17

FROM ghcr.io/home-assistant/base:3.24

ARG BUILD_ARCH
ARG BUILD_VERSION

ENV NEXT_TELEMETRY_DISABLED=1
ENV DO_NOT_TRACK=1
ENV NPM_CONFIG_UPDATE_NOTIFIER=0

RUN apk add --no-cache nodejs npm

WORKDIR /app

COPY --from=prisma-cli /cli/node_modules ./node_modules
COPY --from=source /src/.next/standalone ./
COPY --from=source /src/.next/static ./.next/static
COPY --from=source /src/public ./public
COPY --from=source /src/prisma ./prisma
COPY --from=source /src/prisma.config.ts ./prisma.config.ts

COPY rootfs /

RUN mkdir -p /data/storage/receipts \
    && chmod +x /etc/s6-overlay/s6-rc.d/init-mise/run \
    && chmod +x /etc/s6-overlay/s6-rc.d/mise/run \
    && chmod +x /etc/s6-overlay/s6-rc.d/mise/finish

EXPOSE 3000
