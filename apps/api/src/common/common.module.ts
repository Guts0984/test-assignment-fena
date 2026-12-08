import { Global, Module } from '@nestjs/common';
import { ClockService } from './services/clock.service.js';
import { IdService } from './services/id.service.js';

@Global()
@Module({ providers: [ClockService, IdService], exports: [ClockService, IdService] })
export class CommonModule {}
