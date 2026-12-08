import { DEMO_PASSWORD } from '../attacker/client.js';
import type { TestApp } from './test-app.js';

let ipCounter = 0;

/** Signs in a seeded customer from its own IP and returns an authed GET helper. */
export const signIn = async (t: TestApp, email: string) => {
  ipCounter += 1;
  const ip = `198.51.100.${String(ipCounter)}`;
  const res = await t
    .api()
    .post('/v1/auth/sessions')
    .set('X-Client-Ip', ip)
    .send({ email, password: DEMO_PASSWORD });
  if (res.status !== 201) throw new Error(`login failed for ${email}: ${String(res.status)}`);
  const token = String(res.body.sessionToken);
  return {
    token,
    get: (path: string) =>
      t.api().get(path).set('X-Client-Ip', ip).set('Authorization', `Session ${token}`),
    post: (path: string, body: object, headers: Readonly<Record<string, string>> = {}) =>
      t
        .api()
        .post(path)
        .set('X-Client-Ip', ip)
        .set('Authorization', `Session ${token}`)
        .set(headers)
        .send(body),
  };
};
