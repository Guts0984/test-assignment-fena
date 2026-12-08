import react from '@vitejs/plugin-react';
import { unitConfig } from '../../vitest.shared.js';

export default unitConfig({
  plugins: [react()],
  // `@/*` and `@test/*` imports, from tsconfig.json paths (built into Vite).
  resolve: { tsconfigPaths: true },
  test: {
    setupFiles: ['./test/setup.ts'],
    env: {
      ORDERS_API_URL: 'http://orders.test/v1',
      INTERNAL_API_TOKEN: 'test-internal-token-123',
      APP_ORIGIN: 'http://localhost:8080',
    },
    projects: [
      // Pure models and the BFF route handlers.
      { extends: true, test: { name: 'unit', include: ['src/**/*.test.ts'] } },
      // React components, in a simulated browser.
      {
        extends: true,
        test: {
          name: 'components',
          include: ['src/**/*.test.tsx'],
          environment: 'jsdom',
          setupFiles: ['./test/dom-setup.tsx'],
        },
      },
    ],
  },
});
