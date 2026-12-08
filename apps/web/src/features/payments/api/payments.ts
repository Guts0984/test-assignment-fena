'use client';

import { type OrderDetail, orderDetailSchema, type PayRequest } from '@fena/contracts';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { apiFetch } from '@/shared/api/client';
import { type IntentKey, keyForIntent } from '@/shared/lib/idempotency';

const payRequest = (orderId: string, body: PayRequest, key: string): Promise<OrderDetail> =>
  apiFetch(`/api/orders/${encodeURIComponent(orderId)}/payments`, {
    method: 'POST',
    body,
    schema: orderDetailSchema,
    idempotencyKey: key,
  });

const refundRequest = (orderId: string, key: string): Promise<OrderDetail> =>
  apiFetch(`/api/orders/${encodeURIComponent(orderId)}/refund`, {
    method: 'POST',
    body: {},
    schema: orderDetailSchema,
    idempotencyKey: key,
  });

/**
 * A mutation with one idempotency key per user intent: retrying the same action
 * (double click, network retry) reuses the key; after success the next action is new.
 */
const useIntentMutation = <V>(
  orderId: string,
  run: (vars: V, key: string) => Promise<OrderDetail>,
  onDone: (order: OrderDetail) => void,
) => {
  const [intent, setIntent] = useState<IntentKey | null>(null);
  const mutation = useMutation({
    mutationFn: ({ vars, key }: { readonly vars: V; readonly key: string }) => run(vars, key),
    onSuccess: (order) => {
      setIntent(null);
      onDone(order);
    },
  });
  const mutate = (vars: V) => {
    const next = keyForIntent(intent, { orderId, vars });
    setIntent(next);
    mutation.mutate({ vars, key: next.key });
  };
  return { ...mutation, mutate };
};

export const usePayOrder = (orderId: string, onDone: (order: OrderDetail) => void) =>
  useIntentMutation<PayRequest>(orderId, (body, key) => payRequest(orderId, body, key), onDone);

export const useRequestRefund = (orderId: string, onDone: (order: OrderDetail) => void) =>
  useIntentMutation<null>(orderId, (_vars, key) => refundRequest(orderId, key), onDone);
