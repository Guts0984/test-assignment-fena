/** Redis key the worker refreshes; the compose healthcheck checks its age. */
export const HEARTBEAT_KEY = 'worker:hb';
export const HEARTBEAT_INTERVAL_MS = 5_000;
export const HEARTBEAT_MAX_AGE_MS = 15_000;
