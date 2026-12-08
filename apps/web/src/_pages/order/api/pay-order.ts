'use client';

import { type OrderDetail, orderDetailSchema, type PayRequest } from '@fena/api-schema';
import { apiFetch, useIntentMutation } from '@/shared/api';

const payRequest = (orderId: string, body: PayRequest, key: string): Promise<OrderDetail> =>
  apiFetch(`/api/orders/${encodeURIComponent(orderId)}/payments`, {
    method: 'POST',
    body,
    schema: orderDetailSchema,
    idempotencyKey: key,
  });

export const usePayOrder = (orderId: string, onDone: (order: OrderDetail) => void) =>
  useIntentMutation<PayRequest, OrderDetail>(
    orderId,
    (body, key) => payRequest(orderId, body, key),
    onDone,
  );
