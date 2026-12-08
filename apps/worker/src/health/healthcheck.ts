// Compose healthcheck: exit 0 iff the worker heartbeat in Redis is fresh.
import { Redis } from 'ioredis';
import { HEARTBEAT_KEY, HEARTBEAT_MAX_AGE_MS } from '../heartbeat/heartbeat.keys.js';

const redis = new Redis(process.env.REDIS_URL ?? 'redis://localhost:6379', {
  maxRetriesPerRequest: 1,
  connectTimeout: 2_000,
});

const isFresh = async (): Promise<boolean> => {
  const value = await redis.get(HEARTBEAT_KEY);
  return value !== null && Date.now() - Number(value) < HEARTBEAT_MAX_AGE_MS;
};

const healthy = await isFresh().catch(() => false);
redis.disconnect();
process.exit(healthy ? 0 : 1);
