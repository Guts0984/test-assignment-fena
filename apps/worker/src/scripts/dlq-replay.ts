// Admin: re-queue dead-lettered emails (`pnpm --filter @fena/worker dlq:replay`).
// Each notification goes back to `queued` and gets a fresh set of attempts.
import { createDb, emailNotifications } from '@fena/db';
import { deadEmailJobSchema, emailJobId, QUEUES } from '@fena/platform';
import { Queue } from 'bullmq';
import { eq } from 'drizzle-orm';
import { pino } from 'pino';
import { validateEnv } from '../config/env.schema.js';
import { EMAIL_ATTEMPTS } from '../email/email.processor.js';

const env = validateEnv(process.env);
const log = pino({ level: env.LOG_LEVEL, base: { service: 'dlq-replay' } });
const connection = { url: env.REDIS_URL };
const dlq = new Queue(QUEUES.emailDlq, { connection, prefix: env.QUEUE_PREFIX });
const email = new Queue(QUEUES.email, { connection, prefix: env.QUEUE_PREFIX });
const { db, close } = createDb(env.DATABASE_URL, { max: 1, applicationName: 'dlq-replay' });

let replayed = 0;
for (const job of await dlq.getJobs(['waiting', 'delayed'])) {
  const parsed = deadEmailJobSchema.safeParse(job.data);
  if (!parsed.success) continue;
  const { notificationId } = parsed.data;
  await db
    .update(emailNotifications)
    .set({ status: 'queued', updatedAt: new Date() })
    .where(eq(emailNotifications.id, notificationId));
  // The old job id may still exist as failed: remove it so the id can be reused.
  await email.remove(emailJobId(notificationId));
  await email.add(
    'send',
    { notificationId },
    { jobId: emailJobId(notificationId), attempts: EMAIL_ATTEMPTS, backoff: { type: 'custom' } },
  );
  await job.remove();
  replayed += 1;
}
log.info({ replayed }, 'dead-lettered emails replayed');
await Promise.all([dlq.close(), email.close(), close()]);
