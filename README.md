# Fena — Orders module

Full-stack assessment: the Orders module of a GB/IE e-commerce app (NestJS Orders API + worker, Next.js UI/BFF, PostgreSQL, Redis/BullMQ, nginx, Mailpit — all in Docker).

> Work in progress — built block by block per [`PLAN.md`](PLAN.md). The full README (architecture, decisions, testing, production readiness, AI usage) lands in Block 18.

## Quick start

Prerequisites: Docker Desktop (Compose v2) and `git`. No Node.js needed on the host.

```bash
git clone https://github.com/Guts0984/test-assignment-fena.git && cd test-assignment-fena
cp .env.example .env
docker compose up --build
```

| URL | What |
|---|---|
| http://localhost:8080 | App (Next.js UI + BFF behind nginx) |
| http://localhost:8025 | Mailpit inbox (confirmation / refund emails) |

The Orders API is internal-only (two replicas behind nginx `:8081` on the Docker network) and is not published on the host.

## Development

```bash
docker compose run --rm toolbox pnpm install                          # deps live in a Docker volume
docker compose -f compose.yaml -f compose.dev.yaml watch              # hot reload (Compose Watch)
docker compose run --rm toolbox sh -c "pnpm lint && pnpm typecheck"   # static checks
docker compose -f compose.test.yaml run --rm test pnpm test           # unit tests
docker compose -f compose.test.yaml run --rm test pnpm test:int       # integration (tmpfs Postgres/Redis)
```
