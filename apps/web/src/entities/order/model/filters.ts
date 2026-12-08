import { ORDER_LIST_FILTERS } from '@fena/api-schema';
import { parseAsStringLiteral } from 'nuqs/server';

/** Orders tab in the URL (`/orders?status=paid`), shared by RSC and client. */
export const orderFilterParsers = { status: parseAsStringLiteral(ORDER_LIST_FILTERS) };

export const ORDERS_PAGE_SIZE = 20;
