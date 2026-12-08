import {
  type BrowserContextOptions,
  type Page,
  type TestInfo,
  test as base,
} from '@playwright/test';
import { authFile, type User } from './users.js';

let ipCounter = 0;

/** A fresh, unique client IP (TEST-NET range) so per-IP limits never couple tests. */
export const nextIp = (workerIndex: number): string => {
  ipCounter += 1;
  return `198.18.${String(workerIndex)}.${String((ipCounter % 250) + 1)}`;
};

const DEVICE_KEYS = [
  'baseURL',
  'viewport',
  'userAgent',
  'deviceScaleFactor',
  'isMobile',
  'hasTouch',
] as const;

/** The project's device + baseURL (browser.newContext doesn't apply `use` by itself). */
const projectContext = (testInfo: TestInfo): BrowserContextOptions =>
  Object.fromEntries(
    DEVICE_KEYS.flatMap((k) => {
      const v = testInfo.project.use[k];
      return v === undefined ? [] : [[k, v]];
    }),
  );

type Fixtures = {
  /** Opens a page signed in as `user` in its own context (own client IP). */
  as: (user: User, options?: BrowserContextOptions) => Promise<Page>;
  /** A signed-out page with its own client IP. */
  anonymous: (options?: BrowserContextOptions) => Promise<Page>;
};

export const test = base.extend<Fixtures>({
  as: async ({ browser }, use, testInfo) => {
    const contexts: Awaited<ReturnType<typeof browser.newContext>>[] = [];
    await use(async (user, options = {}) => {
      const context = await browser.newContext({
        ...projectContext(testInfo),
        ...options,
        storageState: authFile(user),
        extraHTTPHeaders: { 'X-Forwarded-For': nextIp(testInfo.workerIndex) },
      });
      contexts.push(context);
      return context.newPage();
    });
    await Promise.all(contexts.map((c) => c.close()));
  },
  anonymous: async ({ browser }, use, testInfo) => {
    const contexts: Awaited<ReturnType<typeof browser.newContext>>[] = [];
    await use(async (options = {}) => {
      const context = await browser.newContext({
        ...projectContext(testInfo),
        ...options,
        extraHTTPHeaders: { 'X-Forwarded-For': nextIp(testInfo.workerIndex) },
      });
      contexts.push(context);
      return context.newPage();
    });
    await Promise.all(contexts.map((c) => c.close()));
  },
});

export { expect } from '@playwright/test';
