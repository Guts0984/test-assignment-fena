import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { Redis } from 'ioredis';
import { HEARTBEAT_INTERVAL_MS, HEARTBEAT_KEY } from './heartbeat.keys.js';

/**
 * Writes a timestamp to Redis every few seconds so the container healthcheck
 * can tell a live worker from a hung one. Block 8 moves the Redis client into
 * a shared RedisModule and the scheduler heartbeat into SchedulersService.
 */
@Injectable()
export class HeartbeatService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(HeartbeatService.name);
  private readonly redis = new Redis(process.env.REDIS_URL ?? 'redis://localhost:6379', {
    lazyConnect: true,
  });
  private timer: NodeJS.Timeout | undefined;

  async onApplicationBootstrap(): Promise<void> {
    await this.redis.connect();
    await this.beat();
    this.timer = setInterval(() => void this.beat(), HEARTBEAT_INTERVAL_MS);
    this.logger.log('worker started');
  }

  async onApplicationShutdown(): Promise<void> {
    clearInterval(this.timer);
    await this.redis.quit();
  }

  private async beat(): Promise<void> {
    try {
      await this.redis.set(HEARTBEAT_KEY, Date.now().toString(), 'PX', HEARTBEAT_INTERVAL_MS * 6);
    } catch (error) {
      this.logger.warn(`heartbeat failed: ${String(error)}`);
    }
  }
}
