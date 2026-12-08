import { Controller, type MessageEvent, Sse } from '@nestjs/common';
import type { Observable } from 'rxjs';
import { ClockService } from '../../common/services/clock.service.js';
import { CurrentCustomer } from '../auth/auth.decorators.js';
import type { CustomerRow } from '../customers/customers.repository.js';
import { LiveService } from './live.service.js';

/**
 * `GET /v1/orders/events` — session-scoped: a customer only ever receives events
 * from their own channel. Must be registered before `GET /v1/orders/:id`
 * (LiveModule is imported before OrdersModule in AppModule).
 */
@Controller('orders/events')
export class LiveController {
  constructor(
    private readonly live: LiveService,
    private readonly clock: ClockService,
  ) {}

  @Sse()
  events(@CurrentCustomer() customer: CustomerRow): Observable<MessageEvent> {
    return this.live.stream(customer.id, () => this.clock.now());
  }
}
