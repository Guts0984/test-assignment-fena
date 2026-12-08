import type { OrderUpdatedEvent } from '@fena/api-schema';
import { customerChannel } from '@fena/messaging';
import { Injectable, Logger } from '@nestjs/common';
import { RedisService } from './redis.service.js';

/** Live updates after commit; best-effort (the UI also refetches). */
@Injectable()
export class EventsPublisher {
  private readonly logger = new Logger(EventsPublisher.name);

  constructor(private readonly redis: RedisService) {}

  async publish(customerId: string, event: OrderUpdatedEvent): Promise<void> {
    try {
      await this.redis.client.publish(customerChannel(customerId), JSON.stringify(event));
    } catch (error) {
      this.logger.warn({ err: error, orderId: event.orderId }, 'live update publish failed');
    }
  }
}
