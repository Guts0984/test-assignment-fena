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
 * One EventSource per tab on the BFF stream. After a reconnect, open queries are
 * refetched to catch anything missed while offline. Every `order.updated` refreshes the
 * affected order + lists (the server is the source of truth) and shows a toast.
 * EventSource reconnects by itself, honouring the server's `retry:` hint.
 */
export const useOrderEvents = (onEvent: (e: OrderUpdatedEvent, message: string | null) => void) => {
  const queryClient = useQueryClient();
  const [state, setState] = useState<LiveState>('connecting');

  useEffect(() => {
    const source = new EventSource('/api/orders/events');
    // Events published while disconnected are not replayed (ids are per connection),
    // so every re-open after a drop re-reads orders from the server (audit M3).
    const lifecycle = { dropped: false };
    const onOpen = () => {
      setState('live');
      if (lifecycle.dropped) {
        void queryClient.invalidateQueries({ queryKey: ['order'] });
        void queryClient.invalidateQueries({ queryKey: ['orders'] });
      }
    };
    const onError = () => {
      setState('reconnecting');
      // eslint-disable-next-line functional/immutable-data -- connection-local flag, never shared
      lifecycle.dropped = true;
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
