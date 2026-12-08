import { Injectable, type OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Redis } from 'ioredis';
import type { Env } from '../../config/env.schema.js';

/** Shared command connection (sessions, rate limits, publish). Subscribers use `duplicate()`. */
@Injectable()
export class RedisService implements OnApplicationShutdown {
  readonly client: Redis;

  constructor(config: ConfigService<Env, true>) {
    this.client = new Redis(config.get('REDIS_URL', { infer: true }), {
      keyPrefix: config.get('REDIS_KEY_PREFIX', { infer: true }),
      maxRetriesPerRequest: 3,
      enableOfflineQueue: true,
    });
  }

  /** A new connection with the same options (needed for SUBSCRIBE). */
  duplicate(): Redis {
    return this.client.duplicate();
  }

  async ping(): Promise<void> {
    await this.client.ping();
  }

  async onApplicationShutdown(): Promise<void> {
    await this.client.quit();
  }
}
