import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, vi } from 'vitest';

// `server-only` throws outside a React Server Component build; in tests it's just a marker.
vi.mock('server-only', () => ({}));

/** One HTTP mock for every test: add handlers per test with `server.use(...)`. */
export const server = setupServer();

// A request no test mocked is a bug in the test, not something to let through.
beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' });
});
afterEach(() => {
  server.resetHandlers();
});
afterAll(() => {
  server.close();
});
