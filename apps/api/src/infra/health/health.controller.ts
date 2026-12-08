import { Controller, Get } from '@nestjs/common';

/** Liveness. Block 4 replaces this with Terminus checks (db + redis). */
@Controller('health')
export class HealthController {
  @Get()
  check(): { status: 'ok' } {
    return { status: 'ok' };
  }
}
