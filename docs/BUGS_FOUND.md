# Bugs found by adversarial tests

Each row is a defect an attack test found before shipping. The failing test is kept as a regression test.

| # | Attack | Impact | Root cause | Fix | Test |
|---|--------|--------|------------|-----|------|
| 1 | 20 parallel wrong-password logins for one email from one IP | The 5-attempt lockout was bypassed: **18 of 20** guesses reached argon2 and returned 401, not 5 | Check-then-act: the lock was checked *before* verification and the failure counted *after* it (~50 ms of argon2), so every in-flight request saw "not locked" | Reserve an attempt slot atomically in one Lua script *before* verifying (`LockoutService.acquire`); success gives the slot back | `apps/api/test/auth.int.test.ts` › "cannot be bypassed with a parallel burst" |
| 2 | Route-table sweep for unauthenticated access (test-harness bug, not a product bug) | The sweep flagged Nest's `/v1{/*splat}` not-found catch-all (404) as an unprotected route | The sweep treated the router's wildcard catch-all entries as endpoints | The sweep skips wildcard entries; unknown paths are still blocked by the pre-routing internal-token middleware (foundation tests) | same file › "route table sweep" |
