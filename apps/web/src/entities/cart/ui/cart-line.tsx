'use client';

import { formatMoney } from '@fena/domain';
import { Trash2 } from 'lucide-react';
import { ProductArt } from '@/shared/ui/product-art';
import { Button } from '@/shared/ui/button';
import type { CartLine as Line } from '../model/cart-reducer';
import { QuantityStepper } from '@/shared/ui/quantity-stepper';

export const CartLine = ({
  line,
  notice,
  onQuantity,
  onRemove,
}: {
  readonly line: Line;
  /** Problem with this line (stock shortfall, no longer sold); shown under it. */
  readonly notice: string | undefined;
  readonly onQuantity: (quantity: number) => void;
  readonly onRemove: () => void;
}) => (
  <li className="flex gap-3 py-4">
    <ProductArt
      productId={line.productId}
      category={line.category}
      className="size-16 shrink-0 rounded-xl"
      iconClassName="size-7"
    />
    <div className="min-w-0 flex-1">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{line.name}</p>
          <p className="text-muted-foreground font-mono text-xs tabular-nums">
            {formatMoney(line.unitPriceMinor, line.currency)} each
          </p>
        </div>
        <Button
          variant="ghost"
          size="icon"
          className="text-muted-foreground hover:text-destructive-ink size-8 shrink-0"
          aria-label={`Remove ${line.name}`}
          onClick={onRemove}
        >
          <Trash2 aria-hidden />
        </Button>
      </div>
      <div className="mt-2 flex items-center justify-between gap-2">
        <QuantityStepper
          size="sm"
          value={line.quantity}
          max={line.maxQuantity}
          label={`Quantity of ${line.name}`}
          onChange={onQuantity}
        />
        <p className="font-mono text-sm font-medium tabular-nums">
          {formatMoney(line.unitPriceMinor * line.quantity, line.currency)}
        </p>
      </div>
      {notice !== undefined && (
        <p role="alert" className="text-destructive-ink mt-2 text-xs">
          {notice}
        </p>
      )}
    </div>
  </li>
);
