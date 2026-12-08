import { type OrderDetail, type PayRequest, payRequestSchema } from '@fena/api-schema';
import { Body, Controller, HttpCode, Param, Post } from '@nestjs/common';
import { IdempotencyKey } from '../../infra/idempotency/idempotency-key.decorator.js';
import { CurrentCustomer } from '../auth/auth.decorators.js';
import type { CustomerRow } from '../customers/customers.repository.js';
import { toOrderDetail } from '../orders/orders.mapper.js';
import { OrdersService } from '../orders/orders.service.js';
import { PaymentsService } from './payments.service.js';

@Controller('orders/:id/payments')
export class PaymentsController {
  constructor(
    private readonly payments: PaymentsService,
    private readonly orders: OrdersService,
  ) {}

  /** 200 with the updated order (new attempt included) [R-PAY-*]. */
  @Post()
  @HttpCode(200)
  async pay(
    @Param('id') id: string,
    @Body({ schema: payRequestSchema }) body: PayRequest,
    @IdempotencyKey() key: string,
    @CurrentCustomer() customer: CustomerRow,
  ): Promise<OrderDetail> {
    // Resolves ownership first (404 for others' / malformed ids), then pays.
    await this.orders.detail(customer, id);
    await this.payments.pay(customer, id, body, key);
    return toOrderDetail(await this.orders.detail(customer, id), this.orders.now());
  }
}
