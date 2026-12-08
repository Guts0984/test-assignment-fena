import 'server-only';
import { z } from 'zod';

const envSchema = z.object({
  /** Internal Orders API base, e.g. http://nginx:8081/v1 — never sent to the browser. */
  ORDERS_API_URL: z.url(),
  INTERNAL_API_TOKEN: z.string().min(16),
  /** Public origin, used for the CSRF Origin check. */
  APP_ORIGIN: z.url().default('http://localhost:8080'),
  /** Same value the API uses; only shown to the customer ("You'll have 10 minutes to pay"). */
  PAYMENT_TTL_SECONDS: z.coerce.number().int().positive().default(600),
  /** Demo inbox link on the order page (dev/demo only; unset in production). */
  MAILPIT_PUBLIC_URL: z.url().optional(),
  COOKIE_SECURE: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
});

export type ServerEnv = z.infer<typeof envSchema>;

const cache: { env?: ServerEnv } = {};

/** Read once, lazily (not at import: `next build` must not need runtime secrets). */
export const serverEnv = (): ServerEnv => {
  // eslint-disable-next-line functional/immutable-data -- one-time memo of validated env
  cache.env ??= envSchema.parse(process.env);
  return cache.env;
};
