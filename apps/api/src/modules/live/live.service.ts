import { type OrderUpdatedEvent, orderUpdatedEventSchema } from '@fena/api-schema';
import { CUSTOMER_CHANNEL_PATTERN } from '@fena/messaging';
import {
  Injectable,
  Logger,
  type MessageEvent,
  type OnApplicationShutdown,
  type OnModuleInit,
} from '@nestjs/common';
import type { Redis } from 'ioredis';
import { interval, map, merge, Observable, Subject } from 'rxjs';
import { RedisService } from '../../infra/redis/redis.service.js';

export const HEARTBEAT_MS = 15_000;
export const RETRY_MS = 3000;
const CHANNEL_PREFIX = 'orders:';

/**
 * Live order updates [Block 11]. ONE Redis pattern subscription per API instance;
 * messages fan out in memory to the open streams of that customer (ref-counted
 * subjects), so browser tabs never cost Redis connections. Every API replica
 * receives every message, so a client on any replica sees events from any producer.
 */
@Injectable()
export class LiveService implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger(LiveService.name);
  private readonly streams = new Map<
    string,
    { subject: Subject<OrderUpdatedEvent>; refs: number }
  >();
  private subscriber: Redis | undefined;

  constructor(private readonly redis: RedisService) {}

  async onModuleInit(): Promise<void> {
    this.subscriber = this.redis.duplicate();
    this.subscriber.on('pmessage', (_pattern: string, channel: string, message: string) => {
      this.dispatch(channel, message);
    });
    await this.subscriber.psubscribe(CUSTOMER_CHANNEL_PATTERN);
  }

  async onApplicationShutdown(): Promise<void> {
    for (const { subject } of this.streams.values()) subject.complete();
    this.streams.clear();
    await this.subscriber?.quit();
  }

  /** SSE stream for one customer: a `ready` event with the retry hint, updates, pings. */
  stream(customerId: string, now: () => Date): Observable<MessageEvent> {
    return new Observable<MessageEvent>((subscriber) => {
      const entry = this.streams.get(customerId) ?? {
        subject: new Subject<OrderUpdatedEvent>(),
        refs: 0,
      };
      entry.refs += 1;
      this.streams.set(customerId, entry);

      subscriber.next({
        type: 'ready',
        retry: RETRY_MS,
        data: { serverTime: now().toISOString() },
      });
      const sub = merge(
        entry.subject.pipe(map((event): MessageEvent => ({ type: 'order.updated', data: event }))),
        interval(HEARTBEAT_MS).pipe(
          map((): MessageEvent => ({ type: 'ping', data: { serverTime: now().toISOString() } })),
        ),
      ).subscribe(subscriber);

      return () => {
        sub.unsubscribe();
        entry.refs -= 1;
        if (entry.refs === 0) this.streams.delete(customerId);
      };
    });
  }

  /** Open streams (for tests and metrics). */
  openStreams(customerId: string): number {
    return this.streams.get(customerId)?.refs ?? 0;
  }

  private dispatch(channel: string, message: string): void {
    if (!channel.startsWith(CHANNEL_PREFIX)) return;
    const entry = this.streams.get(channel.slice(CHANNEL_PREFIX.length));
    if (entry === undefined) return;
    try {
      const parsed = orderUpdatedEventSchema.safeParse(JSON.parse(message));
      if (parsed.success) entry.subject.next(parsed.data);
      else this.logger.warn({ channel }, 'dropped malformed live event');
    } catch {
      this.logger.warn({ channel }, 'dropped non-JSON live event');
    }
  }
}
