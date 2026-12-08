# AI-assisted development — representative moments

Short, honest notes on how an AI coding agent (Claude Code) was used while building the Orders module. They feed README §"AI-assisted development" (brief §8.7). Each entry: context → what the AI did → what was checked/decided by a human-owned process.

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
