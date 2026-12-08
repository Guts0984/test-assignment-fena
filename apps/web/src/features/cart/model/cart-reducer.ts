import { CURRENCIES, ORDER_LIMITS, PRODUCT_CATEGORIES } from '@fena/domain';
import { z } from 'zod';

/** A cart line keeps a display snapshot; the authoritative price comes from the quote. */
export const cartLineSchema = z.object({
  productId: z.string().min(1),
  name: z.string(),
  category: z.enum(PRODUCT_CATEGORIES).nullable(),
  currency: z.enum(CURRENCIES),
  unitPriceMinor: z.number().int().nonnegative(),
  maxQuantity: z.number().int().min(1).max(ORDER_LIMITS.maxQuantity),
  quantity: z.number().int().min(1).max(ORDER_LIMITS.maxQuantity),
});
export type CartLine = z.infer<typeof cartLineSchema>;
export type CartItem = Omit<CartLine, 'quantity'>;

export const cartStateSchema = z.object({
  lines: z.array(cartLineSchema).max(ORDER_LIMITS.maxLines),
});
export type CartState = { readonly lines: readonly CartLine[] };

export const EMPTY_CART: CartState = { lines: [] };

export type CartAction =
  | { readonly type: 'add'; readonly item: CartItem; readonly quantity: number }
  | { readonly type: 'setQuantity'; readonly productId: string; readonly quantity: number }
  | { readonly type: 'remove'; readonly productId: string }
  | { readonly type: 'restore'; readonly line: CartLine; readonly index: number }
  | { readonly type: 'clear' }
  | { readonly type: 'replace'; readonly state: CartState };

const clamp = (quantity: number, max: number): number =>
  Math.min(Math.max(Math.trunc(quantity), ORDER_LIMITS.minQuantity), max, ORDER_LIMITS.maxQuantity);

/** A new product fits only while the order line limit isn't reached [A18]. */
export const canAddProduct = (state: CartState, productId: string): boolean =>
  state.lines.some((l) => l.productId === productId) || state.lines.length < ORDER_LIMITS.maxLines;

export const cartReducer = (state: CartState, action: CartAction): CartState => {
  switch (action.type) {
    case 'add': {
      const existing = state.lines.find((l) => l.productId === action.item.productId);
      if (existing !== undefined) {
        return {
          lines: state.lines.map((l) =>
            l.productId === action.item.productId
              ? {
                  ...l,
                  ...action.item,
                  quantity: clamp(l.quantity + action.quantity, action.item.maxQuantity),
                }
              : l,
          ),
        };
      }
      if (!canAddProduct(state, action.item.productId) || action.item.maxQuantity < 1) return state;
      return {
        lines: [
          ...state.lines,
          { ...action.item, quantity: clamp(action.quantity, action.item.maxQuantity) },
        ],
      };
    }
    case 'setQuantity':
      return {
        lines: state.lines.map((l) =>
          l.productId === action.productId
            ? { ...l, quantity: clamp(action.quantity, l.maxQuantity) }
            : l,
        ),
      };
    case 'remove':
      return { lines: state.lines.filter((l) => l.productId !== action.productId) };
    case 'restore': {
      if (state.lines.some((l) => l.productId === action.line.productId)) return state;
      if (state.lines.length >= ORDER_LIMITS.maxLines) return state;
      const at = Math.min(Math.max(action.index, 0), state.lines.length);
      return { lines: [...state.lines.slice(0, at), action.line, ...state.lines.slice(at)] };
    }
    case 'clear':
      return EMPTY_CART;
    case 'replace':
      return action.state;
  }
};

export const cartCount = (state: CartState): number =>
  state.lines.reduce((n, l) => n + l.quantity, 0);

/** Local ex-VAT subtotal from snapshots (shown until the quote answers). */
export const cartSubtotalMinor = (state: CartState): number =>
  state.lines.reduce((sum, l) => sum + l.unitPriceMinor * l.quantity, 0);

export const cartItems = (
  state: CartState,
): readonly { readonly productId: string; readonly quantity: number }[] =>
  state.lines.map((l) => ({ productId: l.productId, quantity: l.quantity }));

/** Line notice for a stock shortfall reported by the quote. */
export const stockNotice = (available: number): string =>
  available === 0
    ? 'Out of stock — remove it to check out'
    : `Only ${String(available)} available — reduce the quantity to check out`;
