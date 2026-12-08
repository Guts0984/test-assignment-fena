# AI-assisted development — representative moments

Short, honest notes on how an AI coding agent (Claude Code) was used while building the Orders module. They feed README §"AI-assisted development" (brief §8.7). Each entry: context → what the AI did → what was checked/decided by a human-owned process.

## Summary

**Tool:** Claude Code (Anthropic) in the terminal and VS Code, working inside this repository and its Docker toolbox.

**How the work was split:**
- **I owned:** scope, the architecture, how the business rules were read, and every merge.
- **The agent did:** most of the typing, much of the checking, and it raised the questions I then decided.

| Brief §4 asks about | What we did |
|---|---|
| Analysing requirements and planning | Turned the brief into numbered rules and an assumption log (`docs/business-rules.md`, `R-…`, `A1`–`A24`), then 19 small blocks with a Definition of Done (`PLAN.md`). |
| Research | Checked current major versions and their deprecations before coding (`PLAN.md §3`). Examples: Next 16 `proxy.ts`, BullMQ `upsertJobScheduler`, zod 4 `z.email()`, BullMQ 6 job ids without `:`. Tool behaviour was probed in the container, not taken from memory (entry 1). |
| Implementing | Block by block, under the rules in `CLAUDE.md` and two skills in `.claude/skills/` (`testing`, `ship-block`). Each block shipped green from Docker as an auto-merge PR. |
| Reviewing and validating | Each block was smoke-tested on the real stack (curl through the BFF; later Playwright and axe). Mutation checks confirmed the tests can fail. |
| Finding and fixing issues | 6 real bugs, each fixed test-first and logged in `docs/BUGS_FOUND.md` (entries 4, 6). |

**Lessons:**
- **What worked:** a written plan, rules and skills in the repo kept the output consistent across sessions and accounts.
- **What needed correcting:** left alone, the agent over-produced tests and once stopped between blocks without being asked. Both were fixed with explicit standing instructions (entry 5).
- **Rule kept throughout:** nothing was accepted without seeing it work in Docker.

## 1. Planning — reading the plan against the environment (Block 0)

**Prompt (excerpt):** "Read CLAUDE.md, PLAN.md, the brief and the docs … List any contradictions or gaps you find between the docs and the brief. Then start Block 0."

**What happened:** before writing code, the agent cross-checked the plan against the real tooling and found issues that would only have surfaced later:
- `husky` + `lint-staged` + `commitlint` were planned, but the dev environment rule says the host has **no Node** — git hooks fire on the host. Fix: `.husky/pnpm.sh` runs pnpm natively when present, otherwise through `docker compose run --rm toolbox`.
- The plan put `save-prefix`/`engine-strict` in `.npmrc`. A 5-line probe in the toolbox showed **pnpm 12 silently ignores** them there (`pnpm config get save-prefix` → `undefined`); moved to `pnpm-workspace.yaml` and recorded in PLAN.md §3.
- Turborepo refused to run without a `packageManager` field, which PLAN.md rejected because it demands an exact version. The error message pointed to `devEngines.packageManager`, which accepts a range — consistent with the "no exact pins" rule.
- Small doc drift: `GET /v1/me` (PLAN) vs `GET /v1/auth/me` (api.md); a referenced `nginx.e2e.conf` with no block owning it.

**Takeaway:** verify assumptions empirically (probe commands in the container) instead of trusting either the plan or the model's memory of a tool's behaviour.

## 2. Catching our own mistake — a formatter race (Block 0)

**What happened:** the agent appended `**/*.md` to `.prettierignore` from the host and immediately ran `prettier --write .` in the toolbox container. Docker Desktop's file sharing had not yet propagated the change into the VM, so Prettier reformatted the hand-written design docs (table padding, code fences). The agent noticed the tool's "file changed on disk" notice, confirmed the cause with `prettier --file-info`, and — because the repo had no git baseline yet — restored six docs **byte-for-byte** from its own earlier `cat` outputs in the session transcript (sizes matched the originals exactly). For the two docs it had not read in full, it measured that an automatic "un-format" would not be exact and left them formatted (content unchanged), reporting it instead of guessing.

**Takeaway:** make the first commit early (a git baseline makes any bulk rewrite reversible), and treat "a tool touched files I didn't mean to" as an incident: find the cause, restore what can be restored exactly, report what can't.

## 3. Debugging — "no tests" that were really a stripped env var (Block 2)

**What happened:** the DB integration suite passed when run with `pnpm --filter @fena/db test:int` but reported *"no tests"* and failed through `pnpm test:int` (Turborepo). Instead of re-running or loosening the test, the agent compared the two paths, recognised Turborepo 2's **strict env mode** (tasks only see declared env vars, so `DATABASE_URL` never reached Vitest's global setup), and declared `passThroughEnv` for `test:int` only — keeping strict mode (and correct cache keys) for every other task.

**Takeaway:** when the same test behaves differently under two runners, diff the runners' environment before touching the test.

## 4. Attack tests that found a real bug — the lockout race (Block 5)

**What happened:** the agent wrote the brute-force tests "as an attacker" before trusting the lockout. The sequential tests (5 failures → 429) passed, but a test firing **20 wrong guesses in parallel** saw 18 of them evaluated. The lockout checked the lock, ran argon2 (~50 ms), and only then counted the failure, so every in-flight request saw "not locked". The agent kept the failing test, replaced check-then-act with one atomic Redis Lua script that reserves an attempt slot *before* verifying, and logged the bug in `docs/BUGS_FOUND.md`. It then ran a mutation check: it disabled the lockout, the session guard and a validator one at a time, confirmed that the matching tests failed, and restored the code.

**Takeaway:** the happy-path tests for a security control all passed; only the concurrent attack showed the bypass. Security controls need parallel tests and a mutation check, or they can pass without proving anything.

## 5. Owning the test strategy — "fewer, sharper tests" (Blocks 8 and 17)

**Prompt (excerpts):** "Weren't you told to make about 30 integration tests? Now you're over 100." … "Don't go heavy on tests; for E2E, 10 is enough."

**What happened:** the agent had been adding an integration test for nearly every branch. After the correction, the standing policy became about 10–15 integration tests per block, aimed at rules, races and failure paths. The E2E suite became **exactly 10 journeys**. To stay at 10, two planned scenarios were merged ("fail then retry" and "a second tab updates live" became one two-tab test), and the axe accessibility scan took the slot of email-retry visibility, which the worker integration tests already prove.

**Takeaway:** the test budget is a design decision. The AI follows a budget well once it is stated, but it won't set a sensible one on its own.

## 6. Bugs only the real stack could show (Blocks 13–17)

**What happened:** smoke-testing every block through nginx and the BFF, and then the Playwright suite, surfaced bugs that unit tests could not:
- **Silent checkout failure.** All UI mutations failed silently in E2E while API-level setup steps worked. *Agent:* "The browser code uses `crypto.randomUUID()` for idempotency keys; that API only exists in secure contexts, and the E2E app runs at `http://nginx`. On any plain-HTTP host, every checkout and payment click would throw before sending." Fixed with `crypto.getRandomValues` and a unit test that removes `randomUUID`.
- **Item count always 0.** The orders list showed every order with 0 items. A Drizzle subquery rendered `${orders.id}` as a bare `"id"`, which Postgres resolved to `order_items.id`. An integration assertion was added first (it failed), then the fix.
- **Page crash from a client module.** `/orders` crashed because a page-size constant was exported from a `'use client'` module, so on the server it became a client reference and was sent to the API as `?limit=function(){…}`.
- **Contrast.** axe flagged the brand colour at 3.8:1. The agent computed OKLCH→sRGB contrast for candidate shades instead of guessing, and the primary moved to 5.1:1 with matching "ink" tokens for the status colours.

**Takeaway:** a green unit suite says little about deployment-shaped problems (secure contexts, server/client module boundaries, real SQL, real contrast). Cheap smoke tests against the real stack after every block paid for themselves.

## 7. Explaining the system back (ownership check)

**Prompt:** "This project has 2 API copies?"

**Answer (excerpt):** "Yes: `deploy.replicas: 2` behind nginx's internal listener. The API is stateless (sessions, lockout and idempotency keys live in Redis/Postgres), and live updates go through Redis pub/sub, so an event reaches a browser connected to either copy; an integration test proves it with two app instances."

**Takeaway:** asking the agent to explain a design decision in plain words is a quick check that the decision is real and tested, not just written down.
