'use client';

import { type OrderDetail, orderDetailSchema } from '@fena/api-schema';
import { apiFetch, useIntentMutation } from '@/shared/api';

const refundRequest = (orderId: string, key: string): Promise<OrderDetail> =>
  apiFetch(`/api/orders/${encodeURIComponent(orderId)}/refund`, {
    method: 'POST',
    body: {},
    schema: orderDetailSchema,
    idempotencyKey: key,
  });

export const useRequestRefund = (orderId: string, onDone: (order: OrderDetail) => void) =>
  useIntentMutation<null, OrderDetail>(
    orderId,
    (_vars, key) => refundRequest(orderId, key),
    onDone,
  );
