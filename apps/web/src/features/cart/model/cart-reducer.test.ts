import { ORDER_LIMITS } from '@fena/domain';
import { describe, expect, it } from 'vitest';
import {
  type CartItem,
  type CartState,
  canAddProduct,
  cartCount,
  cartReducer,
  cartSubtotalMinor,
  EMPTY_CART,
} from './cart-reducer';

const item = (id: string, over: Partial<CartItem> = {}): CartItem => ({
  productId: id,
  name: `Product ${id}`,
  category: 'furniture',
  currency: 'GBP',
  unitPriceMinor: 1000,
  maxQuantity: 20,
  ...over,
});

const add = (s: CartState, i: CartItem, quantity = 1) =>
  cartReducer(s, { type: 'add', item: i, quantity });

describe('cartReducer', () => {
  it('adds a line, then merges a repeat add into the same line', () => {
    const s = add(add(EMPTY_CART, item('a'), 2), item('a'), 3);
    expect(s.lines).toHaveLength(1);
    expect(s.lines[0]?.quantity).toBe(5);
    expect(cartCount(s)).toBe(5);
    expect(cartSubtotalMinor(s)).toBe(5000);
  });

  it('caps quantity at the stock-limited max and the order limit (20)', () => {
    expect(add(EMPTY_CART, item('a', { maxQuantity: 3 }), 10).lines[0]?.quantity).toBe(3);
    const big = add(add(EMPTY_CART, item('b'), 15), item('b'), 15);
    expect(big.lines[0]?.quantity).toBe(ORDER_LIMITS.maxQuantity);
  });

  it('refuses a 21st distinct product but still merges into existing lines [A18]', () => {
    const full = Array.from({ length: ORDER_LIMITS.maxLines }, (_, i) =>
      item(`p${String(i)}`),
    ).reduce((s, i) => add(s, i), EMPTY_CART);
    expect(canAddProduct(full, 'new')).toBe(false);
    expect(add(full, item('new'))).toBe(full);
    expect(add(full, item('p0')).lines[0]?.quantity).toBe(2);
  });

  it('setQuantity stays within [1, max]', () => {
    const s = add(EMPTY_CART, item('a', { maxQuantity: 4 }));
    const set = (q: number) =>
      cartReducer(s, { type: 'setQuantity', productId: 'a', quantity: q }).lines[0]?.quantity;
    expect(set(0)).toBe(1);
    expect(set(9)).toBe(4);
    expect(set(3)).toBe(3);
  });

  it('remove then restore puts the line back at its position (undo)', () => {
    const s = [item('a'), item('b'), item('c')].reduce((acc, i) => add(acc, i), EMPTY_CART);
    const line = s.lines[1];
    if (line === undefined) throw new Error('missing line');
    const removed = cartReducer(s, { type: 'remove', productId: 'b' });
    expect(removed.lines.map((l) => l.productId)).toEqual(['a', 'c']);
    const restored = cartReducer(removed, { type: 'restore', line, index: 1 });
    expect(restored.lines.map((l) => l.productId)).toEqual(['a', 'b', 'c']);
    // A second undo is a no-op, never a duplicate line.
    expect(cartReducer(restored, { type: 'restore', line, index: 1 })).toBe(restored);
  });

  it('does not mutate the previous state', () => {
    const s = Object.freeze(add(EMPTY_CART, item('a')));
    expect(() =>
      cartReducer(s, { type: 'setQuantity', productId: 'a', quantity: 2 }),
    ).not.toThrow();
    expect(s.lines[0]?.quantity).toBe(1);
    expect(cartReducer(s, { type: 'clear' })).toEqual(EMPTY_CART);
  });
});
