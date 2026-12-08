import path from 'node:path';
import { unitPreset } from '@fena/config/vitest';
import react from '@vitejs/plugin-react';
import tsconfigPaths from 'vite-tsconfig-paths';

export default unitPreset({
  plugins: [tsconfigPaths(), react()],
  resolve: {
    // `server-only` throws outside a React Server build; tests import BFF modules directly.
    alias: { 'server-only': path.join(import.meta.dirname, 'test/server-only-stub.ts') },
  },
  test: {
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['./test/setup.ts'],
    // Component tests render Radix/sonner in jsdom; under parallel load 5 s is too tight.
    testTimeout: 15_000,
    env: {
      ORDERS_API_URL: 'http://orders.test/v1',
      INTERNAL_API_TOKEN: 'test-internal-token-123',
      APP_ORIGIN: 'http://localhost:8080',
    },
  },
});
