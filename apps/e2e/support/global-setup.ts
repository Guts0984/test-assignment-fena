import { chromium, type FullConfig } from '@playwright/test';
import { authFile, PASSWORD, SIGNED_IN, USERS } from './users.js';

/** Signs each user in once through the real login form and saves the session cookie. */
const globalSetup = async (config: FullConfig): Promise<void> => {
  const baseURL = config.projects[0]?.use.baseURL ?? 'http://nginx';
  const browser = await chromium.launch();
  await Promise.all(
    SIGNED_IN.map(async (user, i) => {
      // Own client IP per user: the edge login limit is per IP.
      const context = await browser.newContext({
        baseURL,
        extraHTTPHeaders: { 'X-Forwarded-For': `198.19.0.${String(i + 1)}` },
      });
      const page = await context.newPage();
      await page.goto('/login');
      await page.getByLabel('Email').fill(USERS[user]);
      await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
      await page.getByRole('button', { name: 'Sign in' }).click();
      // Exact: the login page's own heading contains "shopping".
      await page.waitForURL((url) => !url.pathname.startsWith('/login'));
      await page.getByRole('heading', { name: 'Shop', exact: true }).waitFor();
      await context.storageState({ path: authFile(user) });
      await context.close();
    }),
  );
  await browser.close();
};

export default globalSetup;
