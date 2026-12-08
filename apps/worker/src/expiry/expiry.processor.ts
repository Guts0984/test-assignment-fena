import { expiryJobSchema, QUEUES } from '@fena/messaging';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import type { Job } from 'bullmq';
import { ExpiryService } from './expiry.service.js';

export const EXPIRY_JOBS = { expire: 'expire', sweep: 'sweep' } as const;

@Processor(QUEUES.orderExpiry, { concurrency: 5 })
export class ExpiryProcessor extends WorkerHost {
  constructor(private readonly expiry: ExpiryService) {
    super();
  }

  async process(job: Job): Promise<unknown> {
    if (job.name === EXPIRY_JOBS.sweep) return this.expiry.sweep();
    return this.expiry.expire(expiryJobSchema.parse(job.data).orderId);
  }
}
