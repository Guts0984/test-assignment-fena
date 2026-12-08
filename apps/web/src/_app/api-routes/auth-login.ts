import { loginRequestSchema } from '@fena/api-schema';
import { ok } from '@fena/domain';
import { handle, login, readBody, respond, setSessionCookie } from '@/shared/api/index.server';

export const POST = handle(async (req, ctx) => {
  const body = await readBody(req, ctx, loginRequestSchema);
  const result = await login({ ...ctx, sessionToken: null }, body);
  if (!result.ok) return respond(result);
  const { customer, sessionToken, expiresAt } = result.value;
  // The token goes only into the httpOnly cookie, never into the body.
  return setSessionCookie(respond(ok({ customer })), sessionToken, expiresAt);
});
