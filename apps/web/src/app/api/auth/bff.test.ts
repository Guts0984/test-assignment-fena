import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { NextRequest } from 'next/server';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { GET as meGet } from '../me/route';
import { GET as eventsGet } from '../orders/events/route';
import { POST as loginPost } from './login/route';
import { POST as logoutPost } from './logout/route';

const API = 'http://orders.test/v1';
const TOKEN = 'a'.repeat(43);
const customer = {
  id: 'cus_alice',
  name: 'Alice Morgan',
  email: 'alice@example.com',
  deliveryCountry: 'GB',
  orderCurrency: 'GBP',
  completedOrdersCount: 3,
  abandonedOrdersCount: 1,
};

const seen: { headers?: Headers } = {};
const server = setupServer();
beforeAll(() => {
  server.listen();
});
afterEach(() => {
  server.resetHandlers();
});
afterAll(() => {
  server.close();
});

const request = (
  path: string,
  init: { method?: string; body?: unknown; headers?: Record<string, string> } = {},
) =>
  new NextRequest(`http://localhost:8080${path}`, {
    method: init.method ?? 'GET',
    headers: {
      origin: 'http://localhost:8080',
      'content-type': 'application/json',
      'x-real-ip': '203.0.113.9',
      ...init.headers,
    },
    ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
  });

describe('BFF auth routes', () => {
  it('login: sets an httpOnly cookie, never returns the token, forwards trust headers', async () => {
    server.use(
      http.post(`${API}/auth/sessions`, ({ request: r }) => {
        seen.headers = r.headers;
        return HttpResponse.json(
          { sessionToken: TOKEN, expiresAt: '2030-01-01T00:00:00.000Z', customer },
          { status: 201 },
        );
      }),
    );
    const res = await loginPost(
      request('/api/auth/login', {
        method: 'POST',
        body: { email: 'alice@example.com', password: 'Password123!' },
      }),
    );
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).not.toContain(TOKEN);
    expect(JSON.parse(text)).toEqual({ customer });
    const cookie = res.headers.get('set-cookie') ?? '';
    expect(cookie).toContain(`fena_sid=${TOKEN}`);
    expect(cookie.toLowerCase()).toContain('httponly');
    expect(cookie.toLowerCase()).toContain('samesite=lax');
    expect(seen.headers?.get('x-internal-token')).toBe('test-internal-token-123');
    expect(seen.headers?.get('x-client-ip')).toBe('203.0.113.9');
  });

  it('login: passes the lockout through with Retry-After', async () => {
    server.use(
      http.post(`${API}/auth/sessions`, () =>
        HttpResponse.json(
          { error: { code: 'TOO_MANY_ATTEMPTS', message: 'Too many' }, requestId: 'r1' },
          { status: 429, headers: { 'Retry-After': '840' } },
        ),
      ),
    );
    const res = await loginPost(
      request('/api/auth/login', {
        method: 'POST',
        body: { email: 'alice@example.com', password: 'x' },
      }),
    );
    expect(res.status).toBe(429);
    expect(res.headers.get('retry-after')).toBe('840');
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe(
      'TOO_MANY_ATTEMPTS',
    );
  });

  it('never invents a shared client IP when nginx sent none (audit M5)', async () => {
    server.use(
      http.post(`${API}/auth/sessions`, ({ request: r }) => {
        seen.headers = r.headers;
        return HttpResponse.json(
          { error: { code: 'VALIDATION_FAILED', message: 'Client IP required' }, requestId: 'r' },
          { status: 400 },
        );
      }),
    );
    const res = await loginPost(
      request('/api/auth/login', {
        method: 'POST',
        body: { email: 'alice@example.com', password: 'x' },
        headers: { 'x-real-ip': '' },
      }),
    );
    expect(res.status).toBe(400);
    expect(seen.headers?.has('x-client-ip')).toBe(false);
  });

  it('rejects a cross-site mutation (CSRF) without calling the API', async () => {
    const res = await loginPost(
      request('/api/auth/login', {
        method: 'POST',
        body: { email: 'a@b.ie', password: 'x' },
        headers: { origin: 'https://evil.example' },
      }),
    );
    expect(res.status).toBe(403);
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe('CSRF_REJECTED');
  });

  it('logout clears the cookie', async () => {
    server.use(
      http.delete(`${API}/auth/sessions/current`, () => new HttpResponse(null, { status: 204 })),
    );
    const res = await logoutPost(
      request('/api/auth/logout', { method: 'POST', headers: { cookie: `fena_sid=${TOKEN}` } }),
    );
    expect(res.status).toBe(204);
    expect(res.headers.get('set-cookie')).toMatch(/fena_sid=;.*Max-Age=0/i);
  });

  it('maps an upstream 401 to 401 + cleared cookie, and an unreachable API to 503', async () => {
    server.use(
      http.get(`${API}/auth/me`, () =>
        HttpResponse.json(
          { error: { code: 'UNAUTHENTICATED', message: 'no' }, requestId: 'r' },
          { status: 401 },
        ),
      ),
    );
    const res = await meGet(request('/api/me', { headers: { cookie: `fena_sid=${TOKEN}` } }));
    expect(res.status).toBe(401);
    expect(res.headers.get('set-cookie')).toMatch(/Max-Age=0/i);

    server.use(http.get(`${API}/orders/events`, () => HttpResponse.error()));
    const down = await eventsGet(
      request('/api/orders/events', { headers: { cookie: `fena_sid=${TOKEN}` } }),
    );
    expect(down.status).toBe(503);
  });
});
