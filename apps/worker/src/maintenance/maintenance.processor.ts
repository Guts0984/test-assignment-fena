import { QUEUES } from '@fena/messaging';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { MaintenanceService } from './maintenance.service.js';

@Processor(QUEUES.maintenance)
export class MaintenanceProcessor extends WorkerHost {
  constructor(private readonly maintenance: MaintenanceService) {
    super();
  }

  process(): Promise<number> {
    return this.maintenance.purgeIdempotencyKeys();
  }
}
