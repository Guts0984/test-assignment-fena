import { describe, expect, it } from 'vitest';
import { decideRoute, safeNextPath } from './auth-routing';

describe('proxy routing decision', () => {
  it.each([
    [
      { pathname: '/orders/1', search: '?a=1', hasSession: false },
      { kind: 'redirect', to: '/login?next=%2Forders%2F1%3Fa%3D1' },
    ],
    [
      { pathname: '/', search: '', hasSession: false },
      { kind: 'redirect', to: '/login' },
    ],
    [{ pathname: '/api/orders', search: '', hasSession: false }, { kind: 'unauthorized' }],
    [{ pathname: '/api/auth/login', search: '', hasSession: false }, { kind: 'next' }],
    [
      { pathname: '/login', search: '', hasSession: true },
      { kind: 'redirect', to: '/' },
    ],
    [{ pathname: '/orders', search: '', hasSession: true }, { kind: 'next' }],
  ])('%j → %j', (input, expected) => {
    expect(decideRoute(input)).toEqual(expected);
  });

  it('never redirects off-site after login', () => {
    expect(safeNextPath('//evil.example')).toBe('/');
    expect(safeNextPath('https://evil.example')).toBe('/');
    expect(safeNextPath('/orders/1')).toBe('/orders/1');
  });
});
