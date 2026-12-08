import 'server-only';
import { type Quote, type QuoteRequest, quoteSchema } from '@fena/api-schema';
import type { Result } from '@fena/domain';
import type { BffContext } from '../context';
import { callOrdersApi, type UpstreamError } from '../orders-api';

/** Prices a basket with the same domain pricing the order will use (no side effects). */
export const quoteOrder = (
  ctx: BffContext,
  body: QuoteRequest,
): Promise<Result<Quote, UpstreamError>> =>
  callOrdersApi(ctx, { method: 'POST', path: '/orders/quote', body, schema: quoteSchema });
