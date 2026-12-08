import { emailNotifications, orderEvents, orders, outbox } from '@fena/db';
import { emailJobId, QUEUES } from '@fena/platform';
import { getQueueToken } from '@nestjs/bullmq';
import type { Queue } from 'bullmq';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { EmailService } from '../src/email/email.service.js';
import { OutboxRelayService } from '../src/outbox/outbox-relay.service.js';
import { createWorkerTestApp, type WorkerTestApp } from './support/worker-app.js';

describe('confirmation email [R-MAIL-*]', () => {
  let t: WorkerTestApp;
  let email: EmailService;

  beforeAll(async () => {
    t = await createWorkerTestApp();
    email = t.app.get(EmailService);
  });
  afterAll(async () => {
    await t.close();
  });

  const queued = async () => {
    const orderId = await t.insertOrder({
      paymentStatus: 'paid',
      expiresAt: new Date(),
      items: [{ productId: 'prd_mug', quantity: 2 }],
    });
    const [row] = await t.db.db
      .insert(emailNotifications)
      .values({ orderId, type: 'order_confirmed', toEmail: 'alice@example.com' })
      .returning();
    if (row === undefined) throw new Error('insert failed');
    return { orderId, id: row.id };
  };
  const notification = async (id: string) =>
    (await t.db.db.select().from(emailNotifications).where(eq(emailNotifications.id, id)))[0];
  const eventsOf = async (orderId: string) =>
    (await t.db.db.select().from(orderEvents).where(eq(orderEvents.orderId, orderId))).map(
      (e) => e.type,
    );

  it('sends once with the notification id as Message-ID; a duplicate job is skipped', async () => {
    const { orderId, id } = await queued();
    expect(await email.send(id, { finalAttempt: false })).toBe('sent');
    expect(await email.send(id, { finalAttempt: false })).toBe('skipped');
    const mine = t.mail.sent.filter((m) => m.messageId === `<${id}@fena.local>`);
    expect(mine).toHaveLength(1);
    expect(mine[0]?.subject).toMatch(/^Order FN-\d{6} confirmed$/);
    expect(await notification(id)).toMatchObject({ status: 'sent', attempts: 1, lastError: null });
    expect(await eventsOf(orderId)).toEqual(['email_sent']);
  });

  it('records retries and then succeeds; the order is never touched', async () => {
    const { orderId, id } = await queued();
    t.failures.failNext = 2;
    await expect(email.send(id, { finalAttempt: false })).rejects.toThrow(/SMTP/);
    expect(await notification(id)).toMatchObject({ status: 'retrying', attempts: 1 });
    await expect(email.send(id, { finalAttempt: false })).rejects.toThrow();
    expect(await email.send(id, { finalAttempt: false })).toBe('sent');
    expect(await notification(id)).toMatchObject({ status: 'sent', attempts: 3 });
    const [order] = await t.db.db.select().from(orders).where(eq(orders.id, orderId));
    expect(order?.paymentStatus).toBe('paid');
  });

  it('dead-letters after the final attempt and marks the email failed', async () => {
    const { orderId, id } = await queued();
    t.failures.failNext = 1;
    await expect(email.send(id, { finalAttempt: true })).rejects.toThrow();
    expect(await notification(id)).toMatchObject({
      status: 'failed',
      lastError: expect.stringContaining('SMTP'),
    });
    expect(await eventsOf(orderId)).toEqual(['email_failed']);
    const dlq = t.app.get<Queue>(getQueueToken(QUEUES.emailDlq));
    expect((await dlq.getJob(`dead-${id}`))?.data).toMatchObject({ notificationId: id });
  });

  it('relay routes payment.succeeded to one email job', async () => {
    const { orderId, id } = await queued();
    await t.db.db.insert(outbox).values({
      type: 'payment.succeeded',
      aggregateId: orderId,
      payload: { orderId, customerId: 'cus_alice', emailNotificationId: id },
    });
    expect(await t.app.get(OutboxRelayService).relayBatch()).toBe(1);
    const queue = t.app.get<Queue>(getQueueToken(QUEUES.email));
    expect((await queue.getJob(emailJobId(id)))?.opts.attempts).toBe(8);
  });
});
