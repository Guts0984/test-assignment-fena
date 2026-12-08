'use client';

import { ShoppingBag } from 'lucide-react';
import { Button } from '@/shared/ui/button';
import { useCart } from '../model/cart-context';

export const CartButton = () => {
  const cart = useCart();
  return (
    <Button
      variant="ghost"
      size="icon"
      className="relative size-10"
      aria-label={`Open cart, ${String(cart.count)} ${cart.count === 1 ? 'item' : 'items'}`}
      onClick={() => {
        cart.setOpen(true);
      }}
    >
      <ShoppingBag className="size-5" aria-hidden />
      {cart.count > 0 && (
        <span
          // Re-keyed on every add so the bump animation replays.
          key={cart.addedTick}
          aria-hidden
          className="bg-primary text-primary-foreground animate-in zoom-in-50 absolute -top-0.5 -right-0.5 grid h-5 min-w-5 place-items-center rounded-full px-1 font-mono text-[11px] font-semibold tabular-nums duration-200 motion-reduce:animate-none"
        >
          {cart.count > 99 ? '99+' : cart.count}
        </span>
      )}
    </Button>
  );
};
