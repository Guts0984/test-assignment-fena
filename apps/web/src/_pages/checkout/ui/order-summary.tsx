import type { Quote } from '@fena/api-schema';
import { type Currency, formatMoney, formatVatRate } from '@fena/domain';
import { Tag } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { Separator } from '@/shared/ui/separator';
import { Skeleton } from '@/shared/ui/skeleton';

const Row = ({
  label,
  value,
  className,
}: {
  readonly label: React.ReactNode;
  readonly value: string;
  readonly className?: string;
}) => (
  <div className={cn('flex items-center justify-between gap-4 text-sm', className)}>
    <span className="text-muted-foreground">{label}</span>
    <span className="font-mono tabular-nums">{value}</span>
  </div>
);

/** Server-priced summary; dims while a new quote is on its way (no layout shift). */
export const OrderSummary = ({
  quote,
  currency,
  updating,
}: {
  readonly quote: Quote | undefined;
  readonly currency: Currency;
  readonly updating: boolean;
}) => {
  if (quote === undefined) {
    return (
      <div className="grid gap-3" aria-busy="true">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-5 w-full" />
        ))}
      </div>
    );
  }
  const applied = quote.coupon?.status === 'applied' ? quote.coupon : null;
  return (
    <div
      className={cn('grid gap-3 transition-opacity', updating && 'opacity-60')}
      aria-live="polite"
      aria-busy={updating}
    >
      <ul className="grid gap-2">
        {quote.lines.map((l) => (
          <li key={l.productId} className="flex items-start justify-between gap-3 text-sm">
            <span className="min-w-0">
              <span className="line-clamp-1">
                {l.name} <span className="text-muted-foreground">× {l.quantity}</span>
              </span>
              {l.discountMinor > 0 && (
                <span className="text-success-ink inline-flex items-center gap-1 text-xs">
                  <Tag className="size-3" aria-hidden />−{formatMoney(l.discountMinor, currency)}
                </span>
              )}
            </span>
            <span className="font-mono tabular-nums">{formatMoney(l.netMinor, currency)}</span>
          </li>
        ))}
      </ul>
      <Separator />
      <Row label="Subtotal (ex. VAT)" value={formatMoney(quote.subtotalMinor, currency)} />
      {quote.discountMinor > 0 && (
        <Row
          label={
            <span className="inline-flex items-center gap-2">
              Discount
              {applied !== null && (
                <span className="bg-success/12 text-success-ink rounded-full px-2 py-0.5 font-mono text-xs">
                  {applied.code}
                </span>
              )}
            </span>
          }
          value={`−${formatMoney(quote.discountMinor, currency)}`}
          className="text-success-ink"
        />
      )}
      <Row
        label={`VAT (${formatVatRate(quote.vatRateBp)})`}
        value={formatMoney(quote.vatMinor, currency)}
      />
      <Separator />
      <div className="flex items-baseline justify-between gap-4">
        <span className="font-medium">Total</span>
        <span className="font-mono text-2xl font-semibold tracking-tight tabular-nums">
          {formatMoney(quote.totalMinor, currency)}
        </span>
      </div>
    </div>
  );
};
