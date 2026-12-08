import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { RedisService } from '../infra/redis.service.js';
import { HEARTBEAT_INTERVAL_MS, HEARTBEAT_KEY } from './heartbeat.keys.js';

/** Timestamp in Redis every few seconds; the container healthcheck reads it. */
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
      await this.redis.client.set(
        HEARTBEAT_KEY,
        Date.now().toString(),
        'PX',
        HEARTBEAT_INTERVAL_MS * 6,
      );
    } catch (error) {
      this.logger.warn(`heartbeat failed: ${String(error)}`);
    }
  }
}
