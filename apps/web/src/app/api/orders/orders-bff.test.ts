import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { NextRequest } from 'next/server';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { POST as createOrderPost } from './route';

const API = 'http://orders.test/v1';
const KEY = '0190f0c2-7a3c-7b8e-9f00-1234567890ab';
const body = { email: 'alice@example.com', items: [{ productId: 'prd_desk', quantity: 1 }] };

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

const post = (headers: Record<string, string>) =>
  new NextRequest('http://localhost:8080/api/orders', {
    method: 'POST',
    headers: {
      origin: 'http://localhost:8080',
      'content-type': 'application/json',
      cookie: `fena_sid=${'s'.repeat(43)}`,
      ...headers,
    },
    body: JSON.stringify(body),
  });

describe('BFF POST /api/orders', () => {
  it('requires a UUID Idempotency-Key and forwards it with the session; upstream errors pass through', async () => {
    const seen: { key?: string | null; auth?: string | null } = {};
    server.use(
      http.post(`${API}/orders`, ({ request }) => {
        Object.assign(seen, {
          key: request.headers.get('idempotency-key'),
          auth: request.headers.get('authorization'),
        });
        return HttpResponse.json(
          {
            error: { code: 'INSUFFICIENT_STOCK', message: 'No stock', details: { items: [] } },
            requestId: 'r1',
          },
          { status: 409 },
        );
      }),
    );

    const missing = await createOrderPost(post({}));
    expect(missing.status).toBe(400);
    expect(await missing.json()).toMatchObject({ error: { code: 'IDEMPOTENCY_KEY_REQUIRED' } });

    const res = await createOrderPost(post({ 'idempotency-key': KEY }));
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ error: { code: 'INSUFFICIENT_STOCK' } });
    expect(seen).toEqual({ key: KEY, auth: `Session ${'s'.repeat(43)}` });
  });

  it('rejects a cross-site submit before calling the Orders API (CSRF)', async () => {
    const res = await createOrderPost(
      post({ origin: 'https://evil.example', 'idempotency-key': KEY }),
    );
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ error: { code: 'CSRF_REJECTED' } });
  });
});
