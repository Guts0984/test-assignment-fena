'use client';

import { type CreateOrderRequest, type OrderDetail, orderDetailSchema } from '@fena/contracts';
import { useMutation } from '@tanstack/react-query';
import { apiFetch } from '@/shared/api/client';

export const createOrderRequest = (
  body: CreateOrderRequest,
  idempotencyKey: string,
): Promise<OrderDetail> =>
  apiFetch('/api/orders', { method: 'POST', body, schema: orderDetailSchema, idempotencyKey });

export const useCreateOrder = () =>
  useMutation({
    mutationFn: ({ body, key }: { readonly body: CreateOrderRequest; readonly key: string }) =>
      createOrderRequest(body, key),
  });
