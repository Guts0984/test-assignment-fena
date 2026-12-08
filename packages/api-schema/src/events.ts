import { ORDER_STATUSES, PAYMENT_STATUSES } from '@fena/domain';
import { z } from 'zod';
import { isoDateTime } from './common.js';

/** SSE event name for order changes (`GET /v1/orders/events`, proxied by the BFF). */
export const ORDER_UPDATED_EVENT = 'order.updated';

/** Published on `orders:<customerId>` (Redis pub/sub) and streamed as SSE `order.updated`. */
export const orderUpdatedEventSchema = z.object({
  orderId: z.uuid(),
  orderStatus: z.enum(ORDER_STATUSES),
  paymentStatus: z.enum(PAYMENT_STATUSES),
  /** Timeline event that caused the change (e.g. `expired`, `payment_succeeded`). */
  eventType: z.string(),
  at: isoDateTime,
});
export type OrderUpdatedEvent = z.infer<typeof orderUpdatedEventSchema>;
