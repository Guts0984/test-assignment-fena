'use client';

import { Ticket } from 'lucide-react';
import { ToneBadge } from '@/shared/components/tone-badge';
import { cn } from '@/shared/lib/cn';
import { Label } from '@/shared/ui/label';
import { RadioGroup, RadioGroupItem } from '@/shared/ui/radio-group';
import type { CouponOption } from '../model/coupon-options';
import { SectionCard } from './section-card';

const NONE = '__none__';

export const CouponPicker = ({
  options,
  value,
  onChange,
  error,
  disabled = false,
}: {
  readonly options: readonly CouponOption[];
  readonly value: string | null;
  readonly onChange: (code: string | null) => void;
  readonly error: string | null;
  readonly disabled?: boolean;
}) => (
  <SectionCard
    title="Coupon"
    description="One coupon per order. Category coupons discount only matching items."
    invalid={error !== null}
  >
    {options.length === 0 ? (
      <p className="text-muted-foreground text-sm">You don’t have any coupons.</p>
    ) : (
      <RadioGroup
        value={value ?? NONE}
        onValueChange={(v) => {
          onChange(v === NONE ? null : v);
        }}
        disabled={disabled}
        aria-label="Coupon"
      >
        {options.map((o) => {
          const id = `coupon-${o.code}`;
          return (
            <Label
              key={o.code}
              htmlFor={id}
              className={cn(
                'flex items-start gap-3 rounded-xl border p-3 font-normal transition-colors',
                o.selectable ? 'hover:bg-muted/50 cursor-pointer' : 'cursor-not-allowed opacity-70',
                value === o.code && 'border-primary bg-primary/5',
              )}
            >
              <RadioGroupItem id={id} value={o.code} disabled={!o.selectable} className="mt-0.5" />
              <span className="grid flex-1 gap-1">
                <span className="flex flex-wrap items-center gap-2">
                  <Ticket className="text-muted-foreground size-4" aria-hidden />
                  <span className="font-mono text-sm font-semibold">{o.code}</span>
                  <ToneBadge tone={o.status.tone}>{o.status.label}</ToneBadge>
                </span>
                <span className="text-sm">{o.title}</span>
                {o.reason !== null && (
                  <span className="text-muted-foreground text-xs">{o.reason}</span>
                )}
              </span>
            </Label>
          );
        })}
        <Label
          htmlFor="coupon-none"
          className={cn(
            'hover:bg-muted/50 flex cursor-pointer items-center gap-3 rounded-xl border p-3 font-normal',
            value === null && 'border-primary bg-primary/5',
          )}
        >
          <RadioGroupItem id="coupon-none" value={NONE} />
          <span className="text-sm">No coupon</span>
        </Label>
      </RadioGroup>
    )}
    {error !== null && (
      <p role="alert" className="text-destructive-ink mt-3 text-sm">
        {error}
      </p>
    )}
  </SectionCard>
);
