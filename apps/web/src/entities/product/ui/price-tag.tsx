import type { ProductView } from '@fena/api-schema';
import { formatMoney } from '@fena/domain';
import { cn } from '@/shared/lib/cn';

/** Ex-VAT price big (what the customer pays before VAT), incl. VAT small. */
export const PriceTag = ({
  product,
  size = 'md',
}: {
  readonly product: ProductView;
  readonly size?: 'md' | 'lg';
}) =>
  product.unitPriceMinor === null ? (
    <p className="text-muted-foreground text-sm">Not priced in {product.currency}</p>
  ) : (
    <div className="font-mono tabular-nums">
      <p className={cn('font-semibold tracking-tight', size === 'lg' ? 'text-3xl' : 'text-lg')}>
        {formatMoney(product.unitPriceMinor, product.currency)}
        <span className="text-muted-foreground ml-1 font-sans text-xs font-normal">ex. VAT</span>
      </p>
      {product.unitPriceInclVatMinor !== null && (
        <p className="text-muted-foreground text-xs">
          incl. VAT {formatMoney(product.unitPriceInclVatMinor, product.currency)}
        </p>
      )}
    </div>
  );
