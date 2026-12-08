import type { OrderDetail } from '@fena/api-schema';
import { Controller, HttpCode, Param, Post } from '@nestjs/common';
import { IdempotencyKey } from '../../infra/idempotency/idempotency-key.decorator.js';
import { CurrentCustomer } from '../auth/auth.decorators.js';
import type { CustomerRow } from '../customers/customers.repository.js';
import { toOrderDetail } from '../orders/orders.mapper.js';
import { OrdersService } from '../orders/orders.service.js';
import { RefundsService } from './refunds.service.js';

@Controller('orders/:id/refund')
export class RefundsController {
  constructor(
    private readonly refunds: RefundsService,
    private readonly orders: OrdersService,
  ) {}

  /** 202: accepted, the worker completes it asynchronously [R-REF-1]. */
  @Post()
  @HttpCode(202)
  async request(
    @Param('id') id: string,
    @IdempotencyKey() key: string,
    @CurrentCustomer() customer: CustomerRow,
  ): Promise<OrderDetail> {
    await this.orders.detail(customer, id);
    await this.refunds.request(customer, id, key);
    return toOrderDetail(await this.orders.detail(customer, id), this.orders.now());
  }
}
