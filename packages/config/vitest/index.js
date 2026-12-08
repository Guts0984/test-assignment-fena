// Vitest presets. Workspace packages resolve to their TS sources via the
// "@fena/source" export condition, so tests never need a prior build.
import { defineConfig, mergeConfig } from 'vitest/config';

const sourceCondition = ['@fena/source'];

// Workspace packages must be transformed by Vite (not loaded by Node from dist/),
// so the "@fena/source" condition applies and no prior build is needed.
const sharedResolve = {
  resolve: { conditions: sourceCondition },
  ssr: { resolve: { conditions: sourceCondition, externalConditions: sourceCondition } },
};
const inlineWorkspace = { server: { deps: { inline: [/@fena\//] } } };

/** Unit tests for pure packages: node env, fast, no I/O. */
export const unitPreset = (overrides = {}) =>
  mergeConfig(
    defineConfig({
      ...sharedResolve,
      test: {
        ...inlineWorkspace,
        environment: 'node',
        include: ['src/**/*.test.ts', 'test/**/*.test.ts'],
        exclude: ['**/*.int.test.ts', '**/node_modules/**', '**/dist/**'],
        restoreMocks: true,
        coverage: { provider: 'v8', reporter: ['text-summary', 'html'] },
      },
    }),
    overrides,
  );

/** Integration tests against real Postgres/Redis (compose.test.yaml). */
export const integrationPreset = (overrides = {}) =>
  mergeConfig(
    defineConfig({
      ...sharedResolve,
      test: {
        ...inlineWorkspace,
        environment: 'node',
        include: ['test/**/*.int.test.ts'],
        testTimeout: 30_000,
        hookTimeout: 60_000,
        restoreMocks: true,
      },
    }),
    overrides,
  );
