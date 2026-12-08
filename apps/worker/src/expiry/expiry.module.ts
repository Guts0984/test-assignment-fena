import { Module } from '@nestjs/common';
import { OrdersRepository } from '../shared/orders.repository.js';
import { ExpiryProcessor } from './expiry.processor.js';
import { ExpiryService } from './expiry.service.js';

@Module({ providers: [ExpiryService, ExpiryProcessor, OrdersRepository], exports: [ExpiryService] })
export class ExpiryModule {}
