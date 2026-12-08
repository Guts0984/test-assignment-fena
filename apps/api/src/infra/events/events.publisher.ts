import { customerChannel } from '@fena/platform';
import { Injectable, Logger } from '@nestjs/common';
import { RedisService } from '../redis/redis.service.js';

export type OrderUpdatedEvent = {
  readonly type: 'order.updated';
  readonly orderId: string;
  readonly reason: string;
};

/**
 * Fire-and-forget live updates over Redis pub/sub (fan-out across API replicas).
 * Never part of a transaction; a lost message only delays the UI until refetch.
 */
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
