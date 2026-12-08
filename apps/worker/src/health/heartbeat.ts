// Plain constants (no Nest imports): the healthcheck script loads this without booting the app.

/** Redis key the worker refreshes; it expires on its own if the worker stops. */
export const HEARTBEAT_KEY = 'worker:hb';
export const HEARTBEAT_INTERVAL_MS = 5_000;
/** Three missed beats → the key is gone → the container is unhealthy. */
export const HEARTBEAT_TTL_MS = 15_000;
