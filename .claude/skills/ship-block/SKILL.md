---
name: ship-block
description: Ship a finished PLAN.md block in the Fena repo — verify, commit (conventional), push to dev, and keep an auto-merge PR dev→main that merges only when CI is green, without waiting for CI. Use at the end of every block, and at the start of a block to check the previous block's CI.
---

# Ship a block (dev → main via auto-merge)

Repo: `https://github.com/Guts0984/test-assignment-fena.git`. Branches: `dev` (all work), `main` (only green, via PR). Merge method: **merge commit** (keeps dev and main histories aligned — never squash/rebase dev→main).

## One-time setup (Block 0)

```bash
git checkout -b main && git push -u origin main
git checkout -b dev  && git push -u origin dev
gh repo edit Guts0984/test-assignment-fena --enable-auto-merge --enable-merge-commit \
  --enable-squash-merge=false --enable-rebase-merge=false --delete-branch-on-merge=false
# protect main: require the aggregated CI check "ci-gate", no force pushes
gh api -X PUT repos/Guts0984/test-assignment-fena/branches/main/protection --input - <<'JSON'
{ "required_status_checks": { "strict": false, "contexts": ["ci-gate"] },
  "enforce_admins": false, "required_pull_request_reviews": null,
  "restrictions": null, "allow_force_pushes": false, "allow_deletions": false }
JSON
```

CI (`.github/workflows/ci.yml`) runs on `push` to `dev` and `pull_request` to `main`; jobs `lint-typecheck`, `unit`, `integration`, `e2e`; final job **`ci-gate`** `needs:` all of them (single required check).

## At the START of each block — check previous CI (non-blocking)

```bash
gh pr list --base main --head dev --state all --limit 1 --json number,state,mergedAt
gh run list --branch dev --limit 3 --json status,conclusion,displayTitle,databaseId
```

- `success` / merged → continue.
- `in_progress` → continue working; look again at the next ship.
- `failure` → **fix first**: `gh run view <id> --log-failed`, reproduce locally in Docker, fix with a `fix(ci): …` or `fix(<scope>): …` commit, ship again, then start the new block.

## At the END of each block

1. **Verify locally (in Docker)** — all must pass:
   ```bash
   docker compose run --rm toolbox pnpm lint
   docker compose run --rm toolbox pnpm typecheck
   docker compose -f compose.test.yaml run --rm test pnpm test
   docker compose -f compose.test.yaml run --rm test pnpm test:int     # if server code touched
   docker compose up --build -d --wait && docker compose ps             # stack still boots
   ```
   Run E2E locally only for blocks that touch journeys (≥ Block 12) or when CI e2e failed.
2. **Commit** — small conventional commits grouped logically (`feat(orders): create order with stock reservation`, `test(orders): concurrency for last items`, `docs: update assumptions A15`). Body: what & why, rule ids, assumptions added. Never commit `.env`, secrets, `node_modules`, build output, Playwright reports.
3. **Push** — `git push origin dev`.
4. **Ensure an auto-merge PR exists** (idempotent):
   ```bash
   PR=$(gh pr list --base main --head dev --state open --json number --jq '.[0].number')
   if [ -z "$PR" ]; then
     gh pr create --base main --head dev --title "Block N: <short title>" \
       --body "$(printf 'Blocks: N\n\nChecklist: PLAN.md §6 DoD ✔\n\n🤖 Generated with [Claude Code](https://claude.com/claude-code)')"
     PR=$(gh pr list --base main --head dev --state open --json number --jq '.[0].number')
   else
     gh pr edit "$PR" --title "Blocks …–N: <latest title>"
   fi
   gh pr merge "$PR" --auto --merge
   ```
5. **Do not wait.** Mark the block done in the task list and start the next block immediately. CI result is checked at the start of the next block (above).

## Rules

- Never push directly to `main`; never force-push `dev` or `main`.
- Never disable a failing test to get green — fix it, or mark `skip` with a linked TODO in PLAN.md and say so in the commit + final report.
- If auto-merge was disabled (e.g. a new commit pushed after checks), `gh pr merge --auto --merge` again — it's idempotent.
- If `main` received a hotfix, merge `main` into `dev` (`git merge origin/main`), never rebase.
- Commit messages end with the session attribution lines if the environment provides them.
