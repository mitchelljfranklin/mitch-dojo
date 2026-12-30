FROM node:22.23.5-slim AS base
WORKDIR /app
RUN apt-get update \
  && apt-get upgrade -y \
  && apt-get install -y --no-install-recommends curl openssl \
  && rm -rf /var/lib/apt/lists/*

FROM base AS deps
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund --legacy-peer-deps

FROM base AS build
ARG BUILD_COMMIT=unknown
ENV NEXT_TELEMETRY_DISABLED=1
ENV DATABASE_PROVIDER=postgres
ENV DATABASE_URL="postgresql://build:build@localhost:5432/build"
ENV AUTH_SECRET="build-time-placeholder-auth-secret-000000"
ENV APP_ENCRYPTION_KEY="build-time-placeholder-encryption-key-000"
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npx prisma generate
RUN npm run build
RUN node -e "const fs = require('fs'); const raw = (process.env.BUILD_COMMIT || '').trim(); const commit = /^[0-9a-f]{7,40}$/i.test(raw) ? raw.slice(0, 7) : 'unknown'; fs.writeFileSync('.next/build-info.json', JSON.stringify({ version: '0.3.0-rc.9', commit, buildTime: new Date().toISOString() }));"

FROM base AS runner
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
# Docker injects HOSTNAME=<container-id>; the standalone server binds to it
# (container IP only), which breaks in-container localhost checks. Pin it so
# the healthcheck (curl localhost:3000/api/health) can connect.
ENV HOSTNAME=0.0.0.0
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/public ./public
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/.next/build-info.json ./.next/build-info.json
COPY --from=build /app/prisma ./prisma
COPY --from=build /app/prisma.config.ts ./prisma.config.ts
COPY --from=build /app/tsconfig.json ./tsconfig.json
COPY --from=build /app/lib ./lib
COPY --from=build /app/scripts ./scripts
COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/package.json ./package.json
RUN npm prune --production --legacy-peer-deps \
  && rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
  && rm -f /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack
# /app/.data/backups must exist in the image (owned by node) so the named
# volume mounted there inherits usable ownership on first run. Pre-migration
# database backups land in this volume (see migrate-pglite.mjs).
RUN mkdir -p /app/.storage/files /app/.data/pglite /app/.data/backups && chown -R node:node /app/.storage /app/.data
EXPOSE 3000
# Entrypoint: migrate -> seed (once, marker-file guarded) -> serve.
# A script file instead of an inline sh -c one-liner: no quote-nesting
# fragility and ASCII-only (non-ASCII in the Dockerfile has died through
# the git/Actions pipeline before). POSIX sh - keep it dash-compatible.
COPY --from=build /app/scripts/docker-entrypoint.sh ./docker-entrypoint.sh
# Normalise CRLF line endings so Windows checkouts still run under /bin/sh.
RUN sed -i 's/\r$//' ./docker-entrypoint.sh
USER node
ENTRYPOINT ["/bin/sh", "./docker-entrypoint.sh"]
