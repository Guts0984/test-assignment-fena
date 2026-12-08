'use client';

import type { Currency } from '@fena/domain';
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useState,
} from 'react';
import {
  type CartItem,
  type CartLine,
  type CartState,
  canAddProduct,
  cartCount,
  cartReducer,
  cartSubtotalMinor,
  EMPTY_CART,
} from '../model/cart-reducer';
import { cartStorageKey, readCart, writeCart } from '../model/cart-storage';

export type CartApi = {
  readonly state: CartState;
  readonly currency: Currency;
  readonly count: number;
  readonly subtotalMinor: number;
  /** Increments on every add, so the cart button can replay its bump animation. */
  readonly addedTick: number;
  readonly isOpen: boolean;
  readonly setOpen: (open: boolean) => void;
  readonly canAdd: (productId: string) => boolean;
  readonly add: (item: CartItem, quantity: number) => void;
  readonly setQuantity: (productId: string, quantity: number) => void;
  readonly remove: (productId: string) => CartLine | undefined;
  readonly restore: (line: CartLine, index: number) => void;
  readonly clear: () => void;
};

const CartContext = createContext<CartApi | null>(null);

/**
 * Cart state for the signed-in customer, persisted in localStorage per customer id
 * (`fena.cart.<id>`). The server render is always empty; the stored cart is loaded
 * after mount so markup never mismatches.
 */
export const CartProvider = ({
  customerId,
  currency,
  children,
}: {
  readonly customerId: string;
  readonly currency: Currency;
  readonly children: ReactNode;
}) => {
  const key = cartStorageKey(customerId);
  const [state, dispatch] = useReducer(cartReducer, EMPTY_CART);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [isOpen, setOpen] = useState(false);
  const [addedTick, setAddedTick] = useState(0);

  useEffect(() => {
    dispatch({ type: 'replace', state: readCart(window.localStorage, key, currency) });
    setLoadedKey(key);
  }, [key, currency]);

  useEffect(() => {
    if (loadedKey === key) writeCart(window.localStorage, key, state);
  }, [state, key, loadedKey]);

  const api = useMemo<CartApi>(
    () => ({
      state,
      currency,
      count: cartCount(state),
      subtotalMinor: cartSubtotalMinor(state),
      addedTick,
      isOpen,
      setOpen,
      canAdd: (productId) => canAddProduct(state, productId),
      add: (item, quantity) => {
        dispatch({ type: 'add', item, quantity });
        setAddedTick((t) => t + 1);
      },
      setQuantity: (productId, quantity) => {
        dispatch({ type: 'setQuantity', productId, quantity });
      },
      remove: (productId) => {
        const line = state.lines.find((l) => l.productId === productId);
        dispatch({ type: 'remove', productId });
        return line;
      },
      restore: (line, index) => {
        dispatch({ type: 'restore', line, index });
      },
      clear: () => {
        dispatch({ type: 'clear' });
      },
    }),
    [state, currency, addedTick, isOpen],
  );

  return <CartContext value={api}>{children}</CartContext>;
};

export const useCart = (): CartApi => {
  const api = useContext(CartContext);
  if (api === null) throw new Error('useCart must be used inside <CartProvider>');
  return api;
};
