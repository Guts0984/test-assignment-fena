import { Controller, Get, HttpCode, ServiceUnavailableException } from '@nestjs/common';
import {
  HealthCheck,
  HealthCheckService,
  HealthIndicatorService,
  type HealthCheckResult,
} from '@nestjs/terminus';
import { SkipInternalToken } from '../../common/decorators/skip-internal-token.decorator.js';
import { Public } from '../../modules/auth/auth.decorators.js';
import { DatabaseService } from '../database/database.service.js';
import { RedisService } from '../redis/redis.service.js';

/** Readiness: Postgres + Redis reachable. Exempt from the internal token (compose healthcheck). */
@Controller('health')
@SkipInternalToken()
@Public()
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly indicators: HealthIndicatorService,
    private readonly database: DatabaseService,
    private readonly redis: RedisService,
  ) {}

  @Get()
  @HealthCheck()
  @HttpCode(200)
  async check(): Promise<HealthCheckResult> {
    try {
      return await this.health.check([
        () => this.probe('db', () => this.database.ping()),
        () => this.probe('redis', () => this.redis.ping()),
      ]);
    } catch (error) {
      // Terminus reports failures as 503; the filter turns it into our error shape.
      throw error instanceof ServiceUnavailableException
        ? error
        : new ServiceUnavailableException();
    }
  }

  private async probe(key: string, ping: () => Promise<void>) {
    const indicator = this.indicators.check(key);
    try {
      await ping();
      return indicator.up();
    } catch (error) {
      return indicator.down({ message: error instanceof Error ? error.message : 'unreachable' });
    }
  }
}
