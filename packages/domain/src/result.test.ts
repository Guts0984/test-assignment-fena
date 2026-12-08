import { describe, expect, it } from 'vitest';
import { all, err, flatMap, map, ok } from './result.js';

describe('Result', () => {
  it('maps the value of an ok result', () => {
    expect(map(ok(2), (n) => n * 3)).toEqual(ok(6));
  });

  it('leaves an err untouched when mapping', () => {
    expect(map(err('BOOM'), (n: number) => n * 3)).toEqual(err('BOOM'));
  });

  it('chains results with flatMap and short-circuits on the first error', () => {
    const half = (n: number) => (n % 2 === 0 ? ok(n / 2) : err('ODD' as const));
    expect(flatMap(ok(8), half)).toEqual(ok(4));
    expect(flatMap(ok(7), half)).toEqual(err('ODD'));
  });

  it('collects all ok results in order', () => {
    expect(all([ok(1), ok(2), ok(3)])).toEqual(ok([1, 2, 3]));
  });

  it('returns the first error when collecting', () => {
    expect(all([ok(1), err('A'), err('B')])).toEqual(err('A'));
  });
});
