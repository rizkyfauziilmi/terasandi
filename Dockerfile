# Self-hosted image. Build targets:
#   runner   - production server (default)
#   migrator - one-shot drizzle-kit migrate against DATABASE_URL

FROM node:22-bookworm-slim AS base
ENV PNPM_HOME=/pnpm \
    PATH=/pnpm:$PATH
RUN corepack enable
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
# The pnpm store lives in a cache mount, so a source change does not re-download
# every package.
RUN --mount=type=cache,id=pnpm,target=/pnpm/store \
    pnpm install --frozen-lockfile

FROM deps AS builder
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
# Build must not need the real database or secrets; those are read at runtime.
RUN pnpm build

FROM deps AS migrator
ARG VERSION=
ARG REVISION=
LABEL org.opencontainers.image.title="Terasandi migrator" \
      org.opencontainers.image.source="https://github.com/rizkyfauziilmi/terasandi" \
      org.opencontainers.image.version="$VERSION" \
      org.opencontainers.image.revision="$REVISION"
ENV NODE_ENV=production \
    HOME=/tmp
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml drizzle.config.ts ./
COPY drizzle ./drizzle
USER node
# Direct binary, so the one-shot job needs no pnpm download at runtime.
CMD ["node_modules/.bin/drizzle-kit", "migrate"]

FROM node:22-bookworm-slim AS runner
ARG VERSION=
ARG REVISION=
LABEL org.opencontainers.image.title="Terasandi" \
      org.opencontainers.image.source="https://github.com/rizkyfauziilmi/terasandi" \
      org.opencontainers.image.version="$VERSION" \
      org.opencontainers.image.revision="$REVISION"
WORKDIR /app
ENV NODE_ENV=production \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    NEXT_TELEMETRY_DISABLED=1
RUN groupadd --system --gid 1001 nodejs \
    && useradd --system --uid 1001 --gid nodejs nextjs
COPY --from=builder --chown=nextjs:nodejs /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
RUN mkdir -p .next/cache && chown -R nextjs:nodejs .next
USER nextjs
EXPOSE 3000
CMD ["node", "server.js"]
