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
  APP_ORIGIN: z.url().default('http://localhost:8080'),
  SMTP_HOST: z.string().min(1).default('mailpit'),
  SMTP_PORT: int(1025),
  EMAIL_FROM: z.string().min(3).default('Fena Shop <orders@fena.local>'),
  /** Probability (0–1) of a simulated transient SMTP failure (demo retries / DLQ). */
  EMAIL_FAILURE_RATE: z.coerce.number().min(0).max(1).default(0),
  /** Simulated payment-provider refunds [R-REF-1]: failure probability and latency range. */
  REFUND_FAILURE_RATE: z.coerce.number().min(0).max(1).default(0),
  REFUND_MIN_LATENCY_MS: int(1000),
  REFUND_MAX_LATENCY_MS: int(3000),
});

export type Env = z.infer<typeof envSchema>;

export const validateEnv = (raw: Record<string, unknown>): Env => {
  const parsed = envSchema.safeParse(raw);
  if (!parsed.success) throw new Error(`Invalid environment:\n${z.prettifyError(parsed.error)}`);
  return parsed.data;
};
