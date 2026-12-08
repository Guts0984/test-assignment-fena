'use client';

import { Minus, Plus } from 'lucide-react';
import { Button } from '@/shared/ui/button';
import { cn } from '@/shared/lib/cn';

/** − n + control; never goes outside [min, max]. */
export const QuantityStepper = ({
  value,
  onChange,
  min = 1,
  max,
  label,
  disabled = false,
  size = 'md',
}: {
  readonly value: number;
  readonly onChange: (next: number) => void;
  readonly min?: number;
  readonly max: number;
  /** Accessible name, e.g. "Quantity of Oak chair". */
  readonly label: string;
  readonly disabled?: boolean;
  readonly size?: 'sm' | 'md';
}) => {
  const btn = size === 'sm' ? 'size-8' : 'size-10';
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        'bg-background inline-flex items-center rounded-full border',
        disabled && 'opacity-50',
      )}
    >
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className={cn('rounded-full', btn)}
        aria-label="Decrease quantity"
        disabled={disabled || value <= min}
        onClick={() => {
          onChange(Math.max(min, value - 1));
        }}
      >
        <Minus aria-hidden />
      </Button>
      <output aria-live="polite" className="w-7 text-center font-mono text-sm tabular-nums">
        {value}
      </output>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className={cn('rounded-full', btn)}
        aria-label="Increase quantity"
        disabled={disabled || value >= max}
        onClick={() => {
          onChange(Math.min(max, value + 1));
        }}
      >
        <Plus aria-hidden />
      </Button>
    </div>
  );
};
