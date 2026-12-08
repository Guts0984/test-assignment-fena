// Compose healthcheck: exit 0 iff the worker's heartbeat key still exists in Redis.
import { Redis } from 'ioredis';
import { HEARTBEAT_KEY } from './heartbeat.js';

const redis = new Redis(process.env.REDIS_URL ?? 'redis://localhost:6379', {
  maxRetriesPerRequest: 1,
  connectTimeout: 2_000,
});

const healthy = await redis
  .exists(HEARTBEAT_KEY)
  .then((n) => n === 1)
  .catch(() => false);
redis.disconnect();
process.exit(healthy ? 0 : 1);
