import { QUEUES } from '@fena/messaging';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { OutboxRelayService } from './outbox-relay.service.js';

@Processor(QUEUES.outbox)
export class OutboxRelayProcessor extends WorkerHost {
  constructor(private readonly relay: OutboxRelayService) {
    super();
  }

  process(): Promise<number> {
    return this.relay.relayBatch();
  }
}
