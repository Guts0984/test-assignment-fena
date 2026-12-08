// Vitest presets shared by every workspace's vitest config.
import { configDefaults, defineConfig, mergeConfig, type ViteUserConfig } from 'vitest/config';

// Load workspace packages (@fena/*) from their TS sources via the "@fena/source" export
// condition, transformed by Vite, so tests never need a prior build.
const source = ['@fena/source'];
const base = defineConfig({
  resolve: { conditions: source },
  ssr: { resolve: { conditions: source, externalConditions: source } },
  test: { server: { deps: { inline: [/@fena\//] } }, restoreMocks: true },
});

/** Unit tests: fast, no I/O. */
export const unitConfig = (overrides: ViteUserConfig = {}): ViteUserConfig =>
  mergeConfig(
    mergeConfig(base, {
      test: { exclude: [...configDefaults.exclude, '**/*.int.test.ts'] },
    }),
    overrides,
  );

/** Integration tests against real Postgres/Redis (compose.test.yaml). */
export const integrationConfig = (overrides: ViteUserConfig = {}): ViteUserConfig =>
  mergeConfig(
    mergeConfig(base, {
      test: { include: ['test/**/*.int.test.ts'], testTimeout: 30_000, hookTimeout: 60_000 },
    }),
    overrides,
  );
