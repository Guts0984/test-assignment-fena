# Fena — Orders module

Full-stack assessment: the Orders module of a GB/IE e-commerce app (NestJS Orders API + worker, Next.js UI/BFF, PostgreSQL, Redis/BullMQ, nginx, Mailpit — all in Docker).

> Work in progress — built block by block per [`PLAN.md`](PLAN.md). The full README (setup, architecture, decisions, testing, production readiness, AI usage) lands in Block 18.

## Prerequisites

Docker Desktop (Compose v2), `git`. No Node.js on the host — every Node/pnpm command runs in the `toolbox` container:

```bash
docker compose run --rm toolbox pnpm install
docker compose run --rm toolbox sh -c "pnpm lint && pnpm typecheck && pnpm test"
```
