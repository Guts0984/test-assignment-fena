'use client';

import type { ProductView } from '@fena/api-schema';
import { ShoppingBag } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { QuantityStepper } from '@/shared/ui/quantity-stepper';
import { useCart } from '@/entities/cart';
import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/ui/tooltip';
import { availabilityMeta, maxQuantityFor } from '@/entities/product';

/** Stepper + Add; disabled with the reason in a tooltip when the product can't be bought. */
export const AddToCart = ({
  product,
  size = 'md',
}: {
  readonly product: ProductView;
  readonly size?: 'md' | 'lg';
}) => {
  const cart = useCart();
  const [quantity, setQuantity] = useState(1);
  const meta = availabilityMeta(
    product.stock.availability,
    product.stock.remaining,
    product.currency,
  );
  const inCart = cart.state.lines.find((l) => l.productId === product.id)?.quantity ?? 0;
  const max = maxQuantityFor(product);
  const roomLeft = Math.max(0, max - inCart);
  const lineLimitReached = !cart.canAdd(product.id);
  const reason =
    meta.reason ??
    (lineLimitReached ? 'Your cart is full (20 different products)' : null) ??
    (roomLeft === 0 ? `You already have the maximum (${String(max)}) in your cart` : null);
  const disabled = !meta.purchasable || product.unitPriceMinor === null || reason !== null;

  const add = () => {
    if (product.unitPriceMinor === null) return;
    const qty = Math.min(quantity, roomLeft);
    cart.add(
      {
        productId: product.id,
        name: product.name,
        category: product.category,
        currency: product.currency,
        unitPriceMinor: product.unitPriceMinor,
        maxQuantity: max,
      },
      qty,
    );
    setQuantity(1);
    toast.success(`Added ${String(qty)} × ${product.name}`, {
      action: {
        label: 'View cart',
        onClick: () => {
          cart.setOpen(true);
        },
      },
    });
  };

  const button = (
    <Button
      size={size === 'lg' ? 'lg' : 'default'}
      className={cn('flex-1', size === 'md' && 'h-10')}
      disabled={disabled}
      onClick={add}
      aria-label={`Add ${product.name} to cart`}
    >
      <ShoppingBag className="size-5" aria-hidden />
      Add
    </Button>
  );

  return (
    <div className="flex items-center gap-2">
      <QuantityStepper
        value={Math.min(quantity, Math.max(1, roomLeft))}
        onChange={setQuantity}
        max={Math.max(1, roomLeft)}
        disabled={disabled}
        label={`Quantity of ${product.name}`}
        size={size === 'lg' ? 'md' : 'sm'}
      />
      {reason === null ? (
        button
      ) : (
        <Tooltip>
          <TooltipTrigger asChild>
            {/* span: disabled buttons don't fire pointer events, the tooltip needs a target */}
            <span className="flex flex-1" tabIndex={0}>
              {button}
            </span>
          </TooltipTrigger>
          <TooltipContent>{reason}</TooltipContent>
        </Tooltip>
      )}
    </div>
  );
};
