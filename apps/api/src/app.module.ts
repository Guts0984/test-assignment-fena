import { Module } from '@nestjs/common';
import { HealthModule } from './infra/health/health.module.js';

@Module({ imports: [HealthModule] })
export class AppModule {}
