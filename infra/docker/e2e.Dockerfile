# syntax=docker/dockerfile:1
# Playwright runner. Debian base (Chromium needs glibc); browsers are installed for
# exactly the @playwright/test version the lockfile resolved (PLAN.md §3).
FROM node:24-bookworm-slim
RUN npm i -g pnpm@12 && pnpm config set --global store-dir /pnpm/store
WORKDIR /repo
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY packages/config/package.json packages/config/
COPY apps/e2e/package.json apps/e2e/
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --filter @fena/e2e...
RUN cd apps/e2e && pnpm exec playwright install --with-deps chromium
COPY packages/config packages/config
COPY apps/e2e apps/e2e
WORKDIR /repo/apps/e2e
CMD ["pnpm", "exec", "playwright", "test"]
