import { Module } from '@nestjs/common';
import { OrdersRepository } from '../shared/orders.repository.js';
import { PaymentProviderStub } from './payment-provider.stub.js';
import { RefundProcessor } from './refund.processor.js';
import { RefundService } from './refund.service.js';
import { RefundsRepository } from './refunds.repository.js';

@Module({
  providers: [
    RefundService,
    RefundProcessor,
    RefundsRepository,
    PaymentProviderStub,
    OrdersRepository,
  ],
})
export class RefundsModule {}
