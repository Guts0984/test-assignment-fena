import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { RedisService } from '../infra/redis.service.js';
import { HEARTBEAT_INTERVAL_MS, HEARTBEAT_KEY, HEARTBEAT_TTL_MS } from './heartbeat.js';

/** Refreshes a short-lived Redis key every few seconds; the container healthcheck checks it exists. */
@Injectable()
export class HeartbeatService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(HeartbeatService.name);
  private timer: NodeJS.Timeout | undefined;

  constructor(private readonly redis: RedisService) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.beat();
    this.timer = setInterval(() => void this.beat(), HEARTBEAT_INTERVAL_MS);
    this.logger.log('worker started');
  }

  onApplicationShutdown(): void {
    clearInterval(this.timer);
  }

  private async beat(): Promise<void> {
    try {
      await this.redis.client.set(HEARTBEAT_KEY, '1', 'PX', HEARTBEAT_TTL_MS);
    } catch (error) {
      this.logger.warn(`heartbeat failed: ${String(error)}`);
    }
  }
}
