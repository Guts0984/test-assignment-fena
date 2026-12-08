import { z } from 'zod';

const int = (fallback: number) => z.coerce.number().int().nonnegative().default(fallback);

/** Every env var the worker reads, validated once at boot (fail fast). */
export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test', 'e2e']).default('production'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  DATABASE_URL: z.url(),
  DATABASE_POOL_MAX: int(5),
  REDIS_URL: z.url(),
  QUEUE_PREFIX: z.string().min(1).default('bull'),
  OUTBOX_RELAY_EVERY_MS: int(1000),
  EXPIRY_SWEEP_EVERY_MS: int(30_000),
  IDEMPOTENCY_TTL_HOURS: int(24),
});

export type Env = z.infer<typeof envSchema>;

export const validateEnv = (raw: Record<string, unknown>): Env => {
  const parsed = envSchema.safeParse(raw);
  if (!parsed.success) throw new Error(`Invalid environment:\n${z.prettifyError(parsed.error)}`);
  return parsed.data;
};
