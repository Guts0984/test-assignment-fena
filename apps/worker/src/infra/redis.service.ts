import { Injectable, type OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Redis } from 'ioredis';
import type { Env } from '../config/env.schema.js';

/** Command connection for publish + heartbeat (BullMQ manages its own connections). */
@Injectable()
export class RedisService implements OnApplicationShutdown {
  readonly client: Redis;

  constructor(config: ConfigService<Env, true>) {
    this.client = new Redis(config.get('REDIS_URL', { infer: true }), { maxRetriesPerRequest: 3 });
  }

  async onApplicationShutdown(): Promise<void> {
    await this.client.quit();
  }
}
