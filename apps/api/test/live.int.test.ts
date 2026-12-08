import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { customerChannel } from '@fena/messaging';
import { Redis } from 'ioredis';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { LiveService } from '../src/modules/live/live.service.js';
import { signIn } from './support/session.js';
import { createTestApp, INTERNAL_TOKEN, type TestApp } from './support/test-app.js';

type Sse = {
  readonly events: { type: string; data: unknown }[];
  readonly close: () => void;
  readonly status: number;
};

/** Minimal SSE client over fetch (the BFF does the same in Block 12). */
const openSse = async (baseUrl: string, token: string): Promise<Sse> => {
  const abort = new AbortController();
  const res = await fetch(`${baseUrl}/v1/orders/events`, {
    headers: { 'X-Internal-Token': INTERNAL_TOKEN, Authorization: `Session ${token}` },
    signal: abort.signal,
  });
  const events: { type: string; data: unknown }[] = [];
  if (res.body !== null && res.ok) {
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    void (async () => {
      let buffer = '';
      try {
        for (;;) {
          const { value, done } = await reader.read();
          if (done) return;
          buffer += value;
          const frames = buffer.split('\n\n');
          buffer = frames.pop() ?? '';
          for (const frame of frames) {
            const type = /^event: (.*)$/m.exec(frame)?.[1] ?? 'message';
            const data = /^data: (.*)$/m.exec(frame)?.[1];
            events.push({ type, data: data === undefined ? null : JSON.parse(data) });
          }
        }
      } catch {
        // aborted
      }
    })();
  }
  return {
    events,
    status: res.status,
    close: () => {
      abort.abort();
    },
  };
};

describe('live updates over SSE', () => {
  let t: TestApp;
  let baseUrl: string;
  let publisher: Redis;

  beforeAll(async () => {
    t = await createTestApp();
    await t.seed();
    const server = t.app.getHttpServer();
    await new Promise<void>((resolve) => server.listen(0, resolve));
    baseUrl = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`;
    // Separate connection = another process (worker or another API replica) publishing.
    publisher = new Redis(process.env.REDIS_URL ?? 'redis://localhost:6379');
  });
  afterAll(async () => {
    await publisher.quit();
    await t.close();
  });

  const event = (orderId: string) => ({
    orderId,
    orderStatus: 'cancelled',
    paymentStatus: 'expired',
    eventType: 'expired',
    at: new Date().toISOString(),
  });

  it('requires a session', async () => {
    const res = await fetch(`${baseUrl}/v1/orders/events`, {
      headers: { 'X-Internal-Token': INTERNAL_TOKEN },
    });
    expect(res.status).toBe(401);
  });

  it('streams events published by another process, only to the owning customer', async () => {
    const emma = await signIn(t, 'emma@example.ie');
    const niamh = await signIn(t, 'niamh@example.ie');
    const emmaStream = await openSse(baseUrl, emma.token);
    const niamhStream = await openSse(baseUrl, niamh.token);
    expect(emmaStream.status).toBe(200);
    await expect.poll(() => emmaStream.events[0]?.type).toBe('ready');
    await expect.poll(() => niamhStream.events[0]?.type).toBe('ready');

    const orderId = randomUUID();
    await publisher.publish(customerChannel('cus_emma'), JSON.stringify(event(orderId)));

    await expect
      .poll(() => emmaStream.events.find((e) => e.type === 'order.updated'))
      .toMatchObject({ data: { orderId, paymentStatus: 'expired' } });
    expect(niamhStream.events.some((e) => JSON.stringify(e.data).includes(orderId))).toBe(false);

    emmaStream.close();
    niamhStream.close();
    await expect.poll(() => t.app.get(LiveService).openStreams('cus_emma')).toBe(0);
  });

  it("pushes the API's own state changes (payment) to the customer's stream", async () => {
    const emma = await signIn(t, 'emma@example.ie');
    const stream = await openSse(baseUrl, emma.token);
    await expect.poll(() => stream.events[0]?.type).toBe('ready');
    const created = await emma.post(
      '/v1/orders',
      { email: 'emma@example.ie', items: [{ productId: 'prd_mug', quantity: 1 }] },
      { 'Idempotency-Key': randomUUID() },
    );
    const id = String(created.body.id);
    await emma.post(
      `/v1/orders/${id}/payments`,
      { outcome: 'success' },
      { 'Idempotency-Key': randomUUID() },
    );
    await expect
      .poll(() =>
        stream.events.find(
          (e) => e.type === 'order.updated' && JSON.stringify(e.data).includes(id),
        ),
      )
      .toMatchObject({
        data: { orderId: id, paymentStatus: 'paid', eventType: 'payment_succeeded' },
      });
    stream.close();
  });
});
