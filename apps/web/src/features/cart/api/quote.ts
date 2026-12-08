'use client';

import { type Quote, type QuoteRequest, quoteSchema } from '@fena/contracts';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { apiFetch } from '@/shared/api/client';
import { useDebouncedValue } from '@/shared/hooks/use-debounced-value';

export const fetchQuote = (body: QuoteRequest): Promise<Quote> =>
  apiFetch('/api/orders/quote', { method: 'POST', body, schema: quoteSchema });

/**
 * Live quote from the server (same pricing function as the order). Debounced so a
 * stepper burst is one request; previous numbers stay on screen while refetching.
 */
export const useQuote = (request: QuoteRequest, { enabled = true, delayMs = 250 } = {}) => {
  const debounced = useDebouncedValue(request, delayMs);
  return useQuery({
    queryKey: ['quote', debounced],
    queryFn: () => fetchQuote(debounced),
    enabled: enabled && debounced.items.length > 0,
    placeholderData: keepPreviousData,
    staleTime: 10_000,
  });
};
