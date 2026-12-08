import { Module } from '@nestjs/common';
import { OutboxRelayProcessor } from './outbox-relay.processor.js';
import { OutboxRelayService } from './outbox-relay.service.js';
import { OutboxRepository } from './outbox.repository.js';

@Module({
  providers: [OutboxRelayService, OutboxRelayProcessor, OutboxRepository],
})
export class OutboxModule {}
