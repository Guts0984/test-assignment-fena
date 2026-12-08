import { emailJobSchema, QUEUES } from '@fena/messaging';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import type { Job } from 'bullmq';
import { EmailService, type SendOutcome } from './email.service.js';

@Processor(QUEUES.email, { concurrency: 5 })
export class EmailProcessor extends WorkerHost {
  constructor(private readonly email: EmailService) {
    super();
  }

  process(job: Job): Promise<SendOutcome> {
    return this.email.send(emailJobSchema.parse(job.data).notificationId, {
      finalAttempt: job.attemptsMade + 1 >= (job.opts.attempts ?? 1),
    });
  }
}
