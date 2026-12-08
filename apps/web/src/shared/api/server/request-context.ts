import 'server-only';
import { cookies, headers } from 'next/headers';
import { type BffContext, buildContext } from './context';
import { SESSION_COOKIE } from './session-cookie';

/** Context for Server Components (route handlers build it from the Request instead). */
export const requestContext = async (): Promise<BffContext> => {
  const [h, c] = await Promise.all([headers(), cookies()]);
  return buildContext(h, c.get(SESSION_COOKIE)?.value ?? null);
};
