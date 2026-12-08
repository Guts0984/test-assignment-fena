import 'server-only';
import type { CustomerView } from '@fena/contracts';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { requestContext } from '@/shared/bff/request-context';
import { getMe } from './auth';

/**
 * The signed-in customer for this render (deduped per request across layout and
 * pages). A stale session goes through the BFF to clear the cookie, then to login.
 */
export const currentCustomer = cache(async (): Promise<CustomerView> => {
  const me = await getMe(await requestContext());
  if (me.ok) return me.value.customer;
  if (me.error.status === 401) redirect('/api/auth/expired');
  throw new Error(me.error.body.error.message);
});
