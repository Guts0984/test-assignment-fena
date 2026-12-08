import { Module } from '@nestjs/common';
import { MaintenanceProcessor } from './maintenance.processor.js';
import { MaintenanceService } from './maintenance.service.js';

@Module({ providers: [MaintenanceService, MaintenanceProcessor] })
export class MaintenanceModule {}
