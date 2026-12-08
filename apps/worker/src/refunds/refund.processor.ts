import { QUEUES, refundJobSchema } from '@fena/platform';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import type { Job } from 'bullmq';
import { type RefundOutcome, RefundService } from './refund.service.js';

export const REFUND_ATTEMPTS = 5;

@Processor(QUEUES.refund, { concurrency: 5 })
export class RefundProcessor extends WorkerHost {
  constructor(private readonly refunds: RefundService) {
    super();
  }

  process(job: Job): Promise<RefundOutcome> {
    return this.refunds.process(refundJobSchema.parse(job.data).refundId, {
      finalAttempt: job.attemptsMade + 1 >= (job.opts.attempts ?? 1),
    });
  }
}
