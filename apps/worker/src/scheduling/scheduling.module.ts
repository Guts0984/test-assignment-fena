import { Module } from '@nestjs/common';
import { SchedulersService } from './schedulers.service.js';

@Module({ providers: [SchedulersService] })
export class SchedulingModule {}
