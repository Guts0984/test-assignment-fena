import { describe, expect, it } from 'vitest';
import { type CartState, EMPTY_CART } from './cart-reducer';
import { cartStorageKey, readCart, writeCart } from './cart-storage';

const memoryStore = (initial: Record<string, string> = {}) => {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => {
      data.set(k, v);
    },
    removeItem: (k: string) => {
      data.delete(k);
    },
  };
};

const cart: CartState = {
  lines: [
    {
      productId: 'prd_chair',
      name: 'Chair',
      category: 'furniture',
      currency: 'GBP',
      unitPriceMinor: 4500,
      maxQuantity: 20,
      quantity: 2,
    },
  ],
};

describe('cart storage', () => {
  const key = cartStorageKey('cus_alice');

  it('round-trips a cart per customer key', () => {
    const store = memoryStore();
    writeCart(store, key, cart);
    expect(key).toBe('fena.cart.cus_alice');
    expect(readCart(store, key, 'GBP')).toEqual(cart);
    writeCart(store, key, EMPTY_CART);
    expect(store.data.has(key)).toBe(false);
  });

  it('resets corrupt, invalid or other-currency data instead of crashing', () => {
    expect(readCart(memoryStore({ [key]: '{not json' }), key, 'GBP')).toEqual(EMPTY_CART);
    const tampered = memoryStore({
      [key]: JSON.stringify({ lines: [{ productId: 'x', quantity: 999 }] }),
    });
    expect(readCart(tampered, key, 'GBP')).toEqual(EMPTY_CART);
    expect(tampered.data.has(key)).toBe(false);
    expect(readCart(memoryStore({ [key]: JSON.stringify(cart) }), key, 'EUR')).toEqual(EMPTY_CART);
  });

  it('survives a storage that throws (private mode / quota)', () => {
    const broken = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('quota');
      },
      removeItem: () => {
        throw new Error('denied');
      },
    };
    expect(readCart(broken, key, 'GBP')).toEqual(EMPTY_CART);
    expect(() => {
      writeCart(broken, key, cart);
    }).not.toThrow();
  });
});
