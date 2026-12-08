import { afterEach, describe, expect, it, vi } from 'vitest';
import { keyForIntent, newIdempotencyKey } from '@/shared/lib/idempotency';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('newIdempotencyKey', () => {
  it('works on plain-HTTP pages, where crypto.randomUUID does not exist (insecure context)', () => {
    vi.stubGlobal('crypto', { getRandomValues: crypto.getRandomValues.bind(crypto) });
    const key = newIdempotencyKey();
    expect(key).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(keyForIntent(null, { a: 1 }).key).not.toBe(key);
  });
});
