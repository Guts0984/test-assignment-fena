import { z } from 'zod';

const int = (fallback: number) => z.coerce.number().int().nonnegative().default(fallback);
const rate = (fallback: number) => z.coerce.number().min(0).max(1).default(fallback);

/** Every env var the API reads, validated once at boot (fail fast). */
export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test', 'e2e']).default('production'),
  PORT: int(3001),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  DATABASE_URL: z.url(),
  DATABASE_POOL_MAX: int(10),
  REDIS_URL: z.url(),
  /** Isolates keys per test file; empty in real deployments. */
  REDIS_KEY_PREFIX: z.string().default(''),
  QUEUE_PREFIX: z.string().min(1).default('bull'),
  INTERNAL_API_TOKEN: z.string().min(16, 'INTERNAL_API_TOKEN must be at least 16 characters'),
  SESSION_TTL_SECONDS: int(604_800),
  PAYMENT_TTL_SECONDS: int(600),
  LOGIN_MAX_FAILS_PER_PAIR: int(5),
  LOGIN_MAX_FAILS_PER_IP: int(30),
  LOGIN_WINDOW_SECONDS: int(900),
  EMAIL_FAILURE_RATE: rate(0),
  REFUND_FAILURE_RATE: rate(0),
});

export type Env = z.infer<typeof envSchema>;

export const validateEnv = (raw: Record<string, unknown>): Env => {
  const parsed = envSchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error(`Invalid environment:\n${z.prettifyError(parsed.error)}`);
  }
  return parsed.data;
};
