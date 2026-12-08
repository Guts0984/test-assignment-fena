// Attacker / user harness (functional helpers). The Orders API is internal-only: client
// IPs arrive as X-Client-Ip from the BFF, so "a client at IP X" = requests carrying that
// header plus the internal token, exactly as the BFF sends them. (Edge spoofing of
// X-Forwarded-For through nginx is covered by the E2E suite against real nginx.)
import { performance } from 'node:perf_hooks';
import type { TestApp } from '../support/test-app.js';

export const DEMO_PASSWORD = 'Password123!';

export type Client = ReturnType<typeof client>;

export const client = (t: TestApp, { ip }: { readonly ip: string }) => ({
  ip,
  login: (email: string, password: string) =>
    t.api().post('/v1/auth/sessions').set('X-Client-Ip', ip).send({ email, password }),
  get: (path: string, token?: string) => {
    const req = t.api().get(path).set('X-Client-Ip', ip);
    return token === undefined ? req : req.set('Authorization', `Session ${token}`);
  },
  logout: (token: string) =>
    t
      .api()
      .delete('/v1/auth/sessions/current')
      .set('X-Client-Ip', ip)
      .set('Authorization', `Session ${token}`),
});

/** Runs `fn` n times sequentially, returning HTTP statuses. */
export const repeat = async <T extends { status: number }>(
  n: number,
  fn: () => Promise<T>,
): Promise<number[]> => {
  const statuses: number[] = [];
  for (let i = 0; i < n; i += 1) {
    statuses.push((await fn()).status);
  }
  return statuses;
};

/** n requests fired at once (no awaiting in between). */
export const burst = async <T extends { status: number }>(
  n: number,
  fn: () => Promise<T>,
): Promise<number[]> => (await Promise.all(Array.from({ length: n }, fn))).map((r) => r.status);

export const timed = async <T>(fn: () => Promise<T>): Promise<{ result: T; ms: number }> => {
  const start = performance.now();
  const result = await fn();
  return { result, ms: performance.now() - start };
};

export const median = (values: readonly number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
};

/** Unique documentation-range IPs per test so tests never share buckets. */
let nextIp = 1;
export const freshIp = (): string => {
  const n = nextIp;
  nextIp += 1;
  return `203.0.113.${String(n)}`;
};
