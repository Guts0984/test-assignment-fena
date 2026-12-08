# syntax=docker/dockerfile:1
# One multi-stage build for every Node service; compose picks a `target`.
# Stages: base → fetch (lockfile only, cached) → build (turbo) → slim runtimes.

FROM node:24-alpine AS base
RUN apk add --no-cache tini \
 && npm i -g pnpm@12 \
 && pnpm config set --global store-dir /pnpm/store
ENV PNPM_HOME=/pnpm NEXT_TELEMETRY_DISABLED=1
WORKDIR /repo

# Download all deps from the lockfile only → layer survives source changes.
FROM base AS fetch
COPY pnpm-lock.yaml pnpm-workspace.yaml ./
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store pnpm fetch

FROM fetch AS build
COPY . .
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --offline --frozen-lockfile
RUN pnpm turbo run build --filter=@fena/api... --filter=@fena/worker... --filter=@fena/db... --filter=@fena/web...
# Self-contained prod bundles (workspace deps copied in, devDeps dropped).
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm --filter @fena/api deploy --prod /out/api \
 && pnpm --filter @fena/worker deploy --prod /out/worker \
 && pnpm --filter @fena/db deploy --prod /out/db

# Hot-reload image for compose.dev.yaml: full workspace + devDeps, sources synced by Compose Watch.
FROM build AS dev
ENV NODE_ENV=development
CMD ["sh"]

# Slim runtime: no pnpm, no sources, non-root, tini as PID 1 (signals, zombies).
FROM node:24-alpine AS runtime
RUN apk add --no-cache tini
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
WORKDIR /app
USER node
ENTRYPOINT ["/sbin/tini", "--"]

FROM runtime AS api
COPY --from=build --chown=node:node /out/api ./
EXPOSE 3001
CMD ["node", "dist/main.js"]

FROM runtime AS worker
COPY --from=build --chown=node:node /out/worker ./
CMD ["node", "dist/main.js"]

FROM runtime AS migrate
COPY --from=build --chown=node:node /out/db ./
CMD ["node", "dist/migrate.js"]

FROM runtime AS web
COPY --from=build --chown=node:node /repo/apps/web/.next/standalone ./
COPY --from=build --chown=node:node /repo/apps/web/.next/static ./apps/web/.next/static
COPY --from=build --chown=node:node /repo/apps/web/public ./apps/web/public
ENV HOSTNAME=0.0.0.0 PORT=3000
EXPOSE 3000
CMD ["node", "apps/web/server.js"]
