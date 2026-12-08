import { describe, expect, it } from 'vitest';
import { safeNextPath } from './safe-next-path';

describe('safeNextPath', () => {
  it('never redirects off-site after login', () => {
    expect(safeNextPath('//evil.example')).toBe('/');
    expect(safeNextPath('https://evil.example')).toBe('/');
    // Browsers treat "\" like "/": "/\evil.example" resolves to http://evil.example (audit M2).
    expect(safeNextPath('/\\evil.example')).toBe('/');
    expect(safeNextPath('/\t/evil.example')).toBe('/');
    expect(safeNextPath('/%5Cevil.example')).toBe('/%5Cevil.example'); // stays a path
    expect(safeNextPath('/orders/1')).toBe('/orders/1');
    expect(safeNextPath('/orders?status=paid')).toBe('/orders?status=paid');
  });
});
