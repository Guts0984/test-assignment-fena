'use client';

import type { OrderUpdatedEvent } from '@fena/api-schema';
import { useRouter } from 'next/navigation';
import { useCallback } from 'react';
import { toast } from 'sonner';
import { cn } from '@/shared/lib/cn';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/ui/tooltip';
import { useOrderEvents } from '../model/use-order-events';

/** Keeps the live stream open for the whole shop and shows its state as a dot. */
export const LiveIndicator = () => {
  const router = useRouter();
  const onEvent = useCallback(
    (e: OrderUpdatedEvent, message: string | null) => {
      if (message !== null) toast.info(message);
      // Completed / abandoned counters in the account menu are server-rendered.
      if (e.eventType === 'payment_succeeded' || e.eventType === 'expired') router.refresh();
    },
    [router],
  );
  const state = useOrderEvents(onEvent);
  const label = state === 'live' ? 'Live updates on' : 'Reconnecting to live updates…';
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          role="status"
          aria-label={label}
          className="grid size-10 place-items-center"
          tabIndex={0}
        >
          <span
            className={cn(
              'size-2.5 rounded-full',
              state === 'live'
                ? 'bg-success shadow-[0_0_0_3px] shadow-success/20'
                : 'bg-muted-foreground/50 animate-pulse motion-reduce:animate-none',
            )}
          />
        </span>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
};
