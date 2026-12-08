import { emailBackoffMs, emailJobSchema, QUEUES } from '@fena/platform';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import type { Job } from 'bullmq';
import { EmailService, type SendOutcome } from './email.service.js';

export const EMAIL_ATTEMPTS = 8;

@Processor(QUEUES.email, {
  concurrency: 5,
  settings: { backoffStrategy: (attemptsMade: number) => emailBackoffMs(attemptsMade) },
})
export class EmailProcessor extends WorkerHost {
  constructor(private readonly email: EmailService) {
    super();
  }

  process(job: Job): Promise<SendOutcome> {
    const attempts = job.opts.attempts ?? 1;
    return this.email.send(emailJobSchema.parse(job.data).notificationId, {
      finalAttempt: job.attemptsMade + 1 >= attempts,
    });
  }
}
