import { getMe } from '@/features/auth/server';
import { contextFrom, handle, respond } from '@/shared/bff/route';

export const dynamic = 'force-dynamic';

export const GET = handle(async (req) => respond(await getMe(contextFrom(req))));
