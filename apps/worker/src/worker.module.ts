import { Module } from '@nestjs/common';
import { HeartbeatService } from './heartbeat/heartbeat.service.js';

@Module({ providers: [HeartbeatService] })
export class WorkerModule {}
