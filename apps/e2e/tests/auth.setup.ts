import { expect, test as setup } from '../support/fixtures.js';
import { authFile, PASSWORD, SIGNED_IN_USERS } from '../support/users.js';

// Signs each customer in once through the BFF and saves the session cookie for the tests.
// The login form itself is exercised by the lockout test in security.spec.ts.
for (const [user, email] of Object.entries(SIGNED_IN_USERS)) {
  setup(`sign in ${user}`, async ({ playwright, baseURL, nextIp }) => {
    if (baseURL === undefined) throw new Error('baseURL is not configured');
    const request = await playwright.request.newContext({
      baseURL,
      // Origin: the BFF's CSRF check. Own IP: the edge login limit is per IP.
      extraHTTPHeaders: { Origin: baseURL, 'X-Forwarded-For': nextIp() },
    });
    const res = await request.post('/api/auth/login', { data: { email, password: PASSWORD } });
    expect(res.status(), await res.text()).toBe(200);
    await request.storageState({ path: authFile(user) });
    await request.dispose();
  });
}
