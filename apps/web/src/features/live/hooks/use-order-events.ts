'use client';

import {
  ORDER_UPDATED_EVENT,
  type OrderUpdatedEvent,
  orderUpdatedEventSchema,
} from '@fena/contracts';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { liveToast } from '../model/live-toast';

export type LiveState = 'connecting' | 'live' | 'reconnecting';

/**
 * One EventSource per tab on the BFF stream. Every `order.updated` refreshes the
 * affected order + lists (the server is the source of truth) and shows a toast.
 * EventSource reconnects by itself, honouring the server's `retry:` hint.
 */
export const useOrderEvents = (onEvent: (e: OrderUpdatedEvent, message: string | null) => void) => {
  const queryClient = useQueryClient();
  const [state, setState] = useState<LiveState>('connecting');

  useEffect(() => {
    const source = new EventSource('/api/orders/events');
    const onOpen = () => {
      setState('live');
    };
    const onError = () => {
      setState('reconnecting');
    };
    const onUpdate = (message: MessageEvent<string>) => {
      const parsed = orderUpdatedEventSchema.safeParse(JSON.parse(message.data));
      if (!parsed.success) return;
      void queryClient.invalidateQueries({ queryKey: ['order', parsed.data.orderId] });
      void queryClient.invalidateQueries({ queryKey: ['orders'] });
      onEvent(parsed.data, liveToast(parsed.data));
    };
    source.addEventListener('open', onOpen);
    source.addEventListener('error', onError);
    source.addEventListener(ORDER_UPDATED_EVENT, onUpdate);
    return () => {
      source.close();
    };
  }, [queryClient, onEvent]);

  return state;
};
