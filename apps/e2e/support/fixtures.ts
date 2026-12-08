import {
  type BrowserContext,
  type BrowserContextOptions,
  type Page,
  test as base,
} from '@playwright/test';
import { authFile, type User } from './users.js';

type Fixtures = {
  /** Opens a page signed in as `user`, in its own context with its own client IP. */
  as: (user: User, options?: BrowserContextOptions) => Promise<Page>;
  /** A signed-out page, in its own context with its own client IP. */
  anonymous: (options?: BrowserContextOptions) => Promise<Page>;
  /** Shared by `as` and `anonymous`; closes every context it opened after the test. */
  openPage: (options: BrowserContextOptions) => Promise<Page>;
};

type WorkerFixtures = {
  /**
   * A fresh client IP (benchmarking range 198.18.0.0/15) for each browser context, so the
   * per-IP login limits never couple tests. nginx trusts X-Forwarded-For only in E2E.
   */
  nextIp: () => string;
};

export const test = base.extend<Fixtures, WorkerFixtures>({
  nextIp: [
    // eslint-disable-next-line no-empty-pattern -- Playwright fixtures must destructure their deps
    async ({}, use, workerInfo) => {
      let issued = 0;
      await use(() => {
        issued += 1;
        return `198.18.${String(workerInfo.workerIndex % 256)}.${String((issued % 250) + 1)}`;
      });
    },
    { scope: 'worker' },
  ],

  // browser.newContext() ignores the config's `use` (baseURL, device), so it is passed on.
  openPage: async ({ browser, nextIp }, use, testInfo) => {
    const contexts: BrowserContext[] = [];
    await use(async (options) => {
      const context = await browser.newContext({
        ...testInfo.project.use,
        ...options,
        extraHTTPHeaders: { 'X-Forwarded-For': nextIp() },
      });
      contexts.push(context);
      return context.newPage();
    });
    await Promise.all(contexts.map((c) => c.close()));
  },

  as: async ({ openPage }, use) => {
    await use((user, options = {}) => openPage({ ...options, storageState: authFile(user) }));
  },

  anonymous: async ({ openPage }, use) => {
    await use((options = {}) => openPage(options));
  },
});

export { expect } from '@playwright/test';
