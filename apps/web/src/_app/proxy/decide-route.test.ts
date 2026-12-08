import { describe, expect, it } from 'vitest';
import { decideRoute } from './decide-route';

const visit = { method: 'GET', search: '', hasSession: false, sameOrigin: true };

describe('proxy routing decision', () => {
  it.each([
    [
      { ...visit, pathname: '/orders/1', search: '?a=1' },
      { kind: 'redirect', to: '/login?next=%2Forders%2F1%3Fa%3D1' },
    ],
    [
      { ...visit, pathname: '/' },
      { kind: 'redirect', to: '/login' },
    ],
    [{ ...visit, pathname: '/api/orders' }, { kind: 'unauthorized' }],
    [{ ...visit, pathname: '/api/auth/login', method: 'POST' }, { kind: 'next' }],
    [
      { ...visit, pathname: '/login', hasSession: true },
      { kind: 'redirect', to: '/' },
    ],
    [{ ...visit, pathname: '/orders', hasSession: true }, { kind: 'next' }],
    // CSRF: cross-site mutations are blocked, even on public paths and with a session.
    [
      { ...visit, pathname: '/api/auth/login', method: 'POST', sameOrigin: false },
      { kind: 'csrf-rejected' },
    ],
    [
      { ...visit, pathname: '/api/orders', method: 'POST', hasSession: true, sameOrigin: false },
      { kind: 'csrf-rejected' },
    ],
    // A cross-site GET is a normal link, not a mutation.
    [{ ...visit, pathname: '/orders', hasSession: true, sameOrigin: false }, { kind: 'next' }],
  ])('%j → %j', (input, expected) => {
    expect(decideRoute(input)).toEqual(expected);
  });
});
