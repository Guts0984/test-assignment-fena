import 'server-only';
import { type Quote, type QuoteRequest, quoteSchema } from '@fena/contracts';
import type { Result } from '@fena/domain';
import type { BffContext } from '@/shared/bff/context';
import { callOrdersApi, type UpstreamError } from '@/shared/bff/orders-api';

/** Prices a basket with the same domain pricing the order will use (no side effects). */
export const quoteOrder = (
  ctx: BffContext,
  body: QuoteRequest,
): Promise<Result<Quote, UpstreamError>> =>
  callOrdersApi(ctx, { method: 'POST', path: '/orders/quote', body, schema: quoteSchema });
