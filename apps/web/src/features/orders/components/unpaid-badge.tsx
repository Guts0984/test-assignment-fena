'use client';

import { orderListResponseSchema } from '@fena/contracts';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@/shared/api/client';

/** Count of orders still waiting for payment, next to "Orders" in the nav. */
export const UnpaidBadge = () => {
  // Key under ['orders'] so live updates (SSE) refresh it with the lists.
  const query = useQuery({
    queryKey: ['orders', 'awaiting_payment', 'badge'],
    queryFn: () =>
      apiFetch('/api/orders?status=awaiting_payment&limit=10', { schema: orderListResponseSchema }),
    staleTime: 15_000,
  });
  const count = query.data?.items.length ?? 0;
  if (count === 0) return null;
  const label = query.data?.nextCursor === null ? String(count) : `${String(count)}+`;
  return (
    <span className="bg-warning text-warning-foreground rounded-full px-1.5 py-px font-mono text-[11px] leading-4 font-semibold tabular-nums">
      {label}
      <span className="sr-only"> awaiting payment</span>
    </span>
  );
};
