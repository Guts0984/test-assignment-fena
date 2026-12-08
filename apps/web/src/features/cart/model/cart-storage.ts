import type { Currency } from '@fena/domain';
import { type CartState, cartStateSchema, EMPTY_CART } from './cart-reducer';

type KeyValueStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export const cartStorageKey = (customerId: string): string => `fena.cart.${customerId}`;

/**
 * Reads a persisted cart. Anything unreadable, invalid or priced in another currency
 * (the customer's market changed) resets to empty instead of breaking the page.
 */
export const readCart = (store: KeyValueStore, key: string, currency: Currency): CartState => {
  try {
    const raw = store.getItem(key);
    if (raw === null) return EMPTY_CART;
    const parsed = cartStateSchema.safeParse(JSON.parse(raw));
    if (!parsed.success || parsed.data.lines.some((l) => l.currency !== currency)) {
      store.removeItem(key);
      return EMPTY_CART;
    }
    return parsed.data;
  } catch {
    return EMPTY_CART;
  }
};

/** Best effort: storage may be full or disabled (private mode). */
export const writeCart = (store: KeyValueStore, key: string, state: CartState): void => {
  try {
    if (state.lines.length === 0) store.removeItem(key);
    else store.setItem(key, JSON.stringify(state));
  } catch {
    // ignore: the cart still works for this page view
  }
};
