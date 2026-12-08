import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { burst, client, DEMO_PASSWORD, freshIp, median, repeat, timed } from './attacker/client.js';
import { createTestApp, type TestApp } from './support/test-app.js';

const ALICE = 'alice@example.com';
const LIAM = 'liam@example.ie';

describe('auth & brute-force protection [R-AUTH-*]', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
    await t.seed();
  });
  afterAll(async () => {
    await t.close();
  });

  describe('login and sessions', () => {
    it('signs in, returns an opaque token and a customer view without secrets', async () => {
      const res = await client(t, { ip: freshIp() }).login(ALICE, DEMO_PASSWORD);
      expect(res.status).toBe(201);
      expect(res.body.sessionToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
      expect(res.body.customer).toEqual({
        id: 'cus_alice',
        name: 'Alice Morgan',
        email: 'alice@example.com',
        deliveryCountry: 'GB',
        orderCurrency: 'GBP',
        completedOrdersCount: 3,
        abandonedOrdersCount: 1,
      });
      expect(JSON.stringify(res.body)).not.toContain('argon2');
    });

    it('treats the email case-insensitively', async () => {
      expect(
        (await client(t, { ip: freshIp() }).login('ALICE@Example.COM', DEMO_PASSWORD)).status,
      ).toBe(201);
    });

    it('resolves the session on /auth/me and revokes it on logout (no replay)', async () => {
      const c = client(t, { ip: freshIp() });
      const token = (await c.login(LIAM, DEMO_PASSWORD)).body.sessionToken as string;

      expect((await c.get('/v1/auth/me', token)).body.customer.id).toBe('cus_liam');
      expect((await c.logout(token)).status).toBe(204);
      const replay = await c.get('/v1/auth/me', token);
      expect(replay.status).toBe(401);
      expect(replay.body.error.code).toBe('UNAUTHENTICATED');
    });

    it('stores only a hash of the token in Redis, with a TTL', async () => {
      const token = (await client(t, { ip: freshIp() }).login(ALICE, DEMO_PASSWORD)).body
        .sessionToken as string;
      const redis = t.redis();
      const keys = await redis.keys(`${t.redisPrefix}sess:*`);
      expect(keys.length).toBeGreaterThan(0);
      expect(keys.some((k) => k.includes(token))).toBe(false);
      const ttls = await Promise.all(keys.map((k) => redis.ttl(k)));
      expect(ttls.every((ttl) => ttl > 0)).toBe(true);
    });
  });

  describe('token attacks', () => {
    it.each([
      { name: 'no Authorization header', header: undefined },
      { name: 'wrong scheme', header: 'Bearer abc' },
      { name: 'random well-formed token', header: `Session ${'A'.repeat(43)}` },
      { name: 'garbage', header: 'Session ../../etc/passwd' },
      { name: 'oversized', header: `Session ${'x'.repeat(5000)}` },
    ])('rejects $name with 401', async ({ header }) => {
      const req = t.api().get('/v1/auth/me');
      const res = header === undefined ? await req : await req.set('Authorization', header);
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHENTICATED');
    });

    it('rejects a token with one character changed', async () => {
      const c = client(t, { ip: freshIp() });
      const token = (await c.login(ALICE, DEMO_PASSWORD)).body.sessionToken as string;
      const tampered = `${token.slice(0, -1)}${token.endsWith('A') ? 'B' : 'A'}`;
      expect((await c.get('/v1/auth/me', tampered)).status).toBe(401);
    });

    it('every non-public route requires a session (route table sweep)', async () => {
      // Paths with `{` are Nest's not-found catch-all (`/v1{/*splat}`), not endpoints.
      const routes = t
        .routes()
        .filter(
          (r) => !r.path.includes('{') && !['/v1/health', '/v1/auth/sessions'].includes(r.path),
        );
      expect(routes.length).toBeGreaterThan(0);
      const statuses = await Promise.all(
        routes.map(async (r) => ({
          ...r,
          status: (await t.api()[r.method](r.path.replace(/:\w+/g, 'x'))).status,
        })),
      );
      expect(statuses.filter((r) => r.status !== 401)).toEqual([]);
    });
  });

  describe('generic failures (no account enumeration) [R-AUTH-5]', () => {
    it('answers unknown email and wrong password identically', async () => {
      const unknown = await client(t, { ip: freshIp() }).login('nobody@example.com', 'whatever1');
      const wrong = await client(t, { ip: freshIp() }).login(ALICE, 'wrong-password');
      expect(unknown.status).toBe(401);
      expect(wrong.status).toBe(401);
      expect({ ...unknown.body, requestId: null }).toEqual({ ...wrong.body, requestId: null });
      expect(unknown.body.error).toEqual({
        code: 'INVALID_CREDENTIALS',
        message: 'Email or password is incorrect',
      });
    });

    it('takes a similar time for unknown email and wrong password (dummy argon2)', async () => {
      const sample = async (email: string) => {
        const runs: number[] = [];
        for (let i = 0; i < 5; i += 1) {
          runs.push(
            (await timed(() => client(t, { ip: freshIp() }).login(email, 'wrong-password'))).ms,
          );
        }
        return median(runs);
      };
      const unknownMs = await sample('ghost@example.com');
      const knownMs = await sample(ALICE);
      expect(unknownMs / knownMs).toBeGreaterThan(0.5);
      expect(unknownMs / knownMs).toBeLessThan(2);
    });

    it('rejects absurdly long passwords before hashing (no argon2 CPU DoS)', async () => {
      const res = await client(t, { ip: freshIp() }).login(ALICE, 'x'.repeat(10_000));
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_FAILED');
    });

    it('ignores mass-assignment fields in the login body', async () => {
      const res = await t
        .api()
        .post('/v1/auth/sessions')
        .set('X-Client-Ip', freshIp())
        .send({ email: ALICE, password: DEMO_PASSWORD, isAdmin: true, customerId: 'cus_oliver' });
      expect(res.status).toBe(201);
      expect(res.body.customer.id).toBe('cus_alice');
    });
  });

  describe('lockout per (email, IP) [R-AUTH-3]', () => {
    it('locks the attacker IP for that email after 5 failures, with Retry-After', async () => {
      const attacker = client(t, { ip: freshIp() });
      expect(await repeat(5, () => attacker.login(LIAM, 'guess'))).toEqual([
        401, 401, 401, 401, 401,
      ]);

      const locked = await attacker.login(LIAM, 'guess');
      expect(locked.status).toBe(429);
      expect(locked.body.error.code).toBe('TOO_MANY_ATTEMPTS');
      expect(Number(locked.headers['retry-after'])).toBeGreaterThan(800);
      expect(Number(locked.headers['retry-after'])).toBeLessThanOrEqual(900);
    });

    it('keeps rejecting the attacker even with the correct password while locked', async () => {
      const attacker = client(t, { ip: freshIp() });
      await repeat(5, () => attacker.login(LIAM, 'guess'));
      expect((await attacker.login(LIAM, DEMO_PASSWORD)).status).toBe(429);
    });

    it('does not lock the victim: the same email from another IP still signs in', async () => {
      const attacker = client(t, { ip: freshIp() });
      await repeat(6, () => attacker.login(ALICE, 'guess'));
      expect((await client(t, { ip: freshIp() }).login(ALICE, DEMO_PASSWORD)).status).toBe(201);
    });

    it('does not lock other accounts from the attacker IP below the per-IP cap', async () => {
      const attacker = client(t, { ip: freshIp() });
      await repeat(6, () => attacker.login(LIAM, 'guess'));
      expect((await attacker.login(ALICE, DEMO_PASSWORD)).status).toBe(201);
    });

    it('resets the pair counter after a successful login [R-AUTH-5]', async () => {
      const user = client(t, { ip: freshIp() });
      await repeat(4, () => user.login(ALICE, 'typo'));
      expect((await user.login(ALICE, DEMO_PASSWORD)).status).toBe(201);
      expect(await repeat(4, () => user.login(ALICE, 'typo'))).toEqual([401, 401, 401, 401]);
      expect((await user.login(ALICE, DEMO_PASSWORD)).status).toBe(201);
    });

    it('cannot be bypassed with a parallel burst: at most 5 guesses are ever evaluated', async () => {
      const attacker = client(t, { ip: freshIp() });
      const statuses = await burst(20, () => attacker.login(LIAM, 'guess'));
      expect(statuses.filter((s) => s === 401)).toHaveLength(5);
      expect(statuses.filter((s) => s === 429)).toHaveLength(15);
    });

    it('cannot be dodged by IPv4-mapped IPv6 notation (one client, one bucket)', async () => {
      const ip = freshIp();
      await repeat(5, () => client(t, { ip: `::ffff:${ip}` }).login(LIAM, 'guess'));
      expect((await client(t, { ip }).login(LIAM, DEMO_PASSWORD)).status).toBe(429);
    });
  });

  describe('per-IP cap across emails (credential stuffing) [R-AUTH-4]', () => {
    it('blocks an IP after 30 failures across many emails, without affecting other IPs', async () => {
      const stuffer = client(t, { ip: freshIp() });
      const statuses = await repeat(30, async () =>
        stuffer.login(`user${String(Math.random()).slice(2, 10)}@example.com`, 'pw'),
      );
      expect(statuses.every((s) => s === 401)).toBe(true);

      expect((await stuffer.login(ALICE, DEMO_PASSWORD)).status).toBe(429);
      expect((await client(t, { ip: freshIp() }).login(ALICE, DEMO_PASSWORD)).status).toBe(201);
    });
  });

  describe('client IP header from the BFF', () => {
    it.each([
      { name: 'missing', value: undefined },
      { name: 'a list (XFF-style)', value: '1.2.3.4, 5.6.7.8' },
      { name: 'with a port', value: '1.2.3.4:5555' },
      { name: 'junk', value: 'localhost' },
    ])(
      'rejects a $name X-Client-Ip with 400 (never falls back to a shared bucket)',
      async ({ value }) => {
        const req = t.api().post('/v1/auth/sessions');
        const res = await (value === undefined ? req : req.set('X-Client-Ip', value)).send({
          email: ALICE,
          password: DEMO_PASSWORD,
        });
        expect(res.status).toBe(400);
        expect(res.body.error.code).toBe('VALIDATION_FAILED');
      },
    );
  });

  describe('limiter key hygiene', () => {
    it('gives every lockout key a TTL (no unbounded growth)', async () => {
      await Promise.all(
        Array.from({ length: 10 }, () => client(t, { ip: freshIp() }).login(LIAM, 'guess')),
      );
      const redis = t.redis();
      const keys = (await redis.keys(`${t.redisPrefix}l*`)).filter((k) =>
        /:(lf|ll|lfip|llip):/.test(k),
      );
      expect(keys.length).toBeGreaterThan(0);
      const ttls = await Promise.all(keys.map((k) => redis.ttl(k)));
      expect(ttls.filter((ttl) => ttl <= 0)).toEqual([]);
    });
  });
});
