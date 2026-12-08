import type { ViteUserConfig } from 'vitest/config';

/** Unit tests for pure packages: node env, fast, no I/O. */
export declare const unitPreset: (overrides?: ViteUserConfig) => ViteUserConfig;
/** Integration tests against real Postgres/Redis (compose.test.yaml). */
export declare const integrationPreset: (overrides?: ViteUserConfig) => ViteUserConfig;
