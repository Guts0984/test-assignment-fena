// Container healthcheck for the web (UI + BFF) process.
export const dynamic = 'force-dynamic';

export const GET = (): Response => Response.json({ status: 'ok' });
