import { ORDER_STATUSES, PAYMENT_STATUSES } from '@fena/domain';
import { z } from 'zod';

/** Published on `orders:<customerId>` (Redis pub/sub) and streamed as SSE `order.updated`. */
export const orderUpdatedEventSchema = z.object({
  orderId: z.uuid(),
  orderStatus: z.enum(ORDER_STATUSES),
  paymentStatus: z.enum(PAYMENT_STATUSES),
  /** Timeline event that caused the change (e.g. `expired`, `payment_succeeded`). */
  eventType: z.string(),
  at: z.iso.datetime({ offset: true }),
});
export type OrderUpdatedEvent = z.infer<typeof orderUpdatedEventSchema>;
