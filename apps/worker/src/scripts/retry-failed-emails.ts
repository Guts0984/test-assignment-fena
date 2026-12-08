// Admin: resend emails that failed every attempt (`pnpm --filter @fena/worker emails:retry`).
// BullMQ keeps them in the email queue's failed list for a week; each one goes back to
// `queued` and gets a fresh set of attempts.
import { createDb, emailNotifications } from '@fena/db';
import { emailJobSchema, QUEUES } from '@fena/messaging';
import { Queue } from 'bullmq';
import { eq } from 'drizzle-orm';
import { pino } from 'pino';
import { validateEnv } from '../config/env.schema.js';

const env = validateEnv(process.env);
const log = pino({ level: env.LOG_LEVEL, base: { service: 'retry-failed-emails' } });
const email = new Queue(QUEUES.email, {
  connection: { url: env.REDIS_URL },
  prefix: env.QUEUE_PREFIX,
});
const { db, close } = createDb(env.DATABASE_URL, {
  max: 1,
  applicationName: 'retry-failed-emails',
});

let retried = 0;
for (const job of await email.getFailed()) {
  const parsed = emailJobSchema.safeParse(job.data);
  if (!parsed.success) continue;
  await db
    .update(emailNotifications)
    .set({ status: 'queued', updatedAt: new Date() })
    .where(eq(emailNotifications.id, parsed.data.notificationId));
  await job.retry('failed', { resetAttemptsMade: true });
  retried += 1;
}
log.info({ retried }, 'failed emails queued again');
await Promise.all([email.close(), close()]);
