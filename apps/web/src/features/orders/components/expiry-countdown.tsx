'use client';

import { formatClock, useCountdown } from '@/shared/hooks/use-countdown';
import { cn } from '@/shared/lib/cn';
import { countdownTone } from '../model/expiry';

const TONE_TEXT = {
  normal: 'text-foreground',
  warning: 'text-amber-600 dark:text-warning',
  critical: 'text-destructive',
} as const;
const TONE_STROKE = {
  normal: 'stroke-primary',
  warning: 'stroke-warning',
  critical: 'stroke-destructive',
} as const;

/** "4:59" ticking to the (clock-corrected) deadline. */
export const ExpiryCountdown = ({ deadline }: { readonly deadline: number }) => {
  const seconds = useCountdown(deadline);
  return (
    <span className={cn('font-mono tabular-nums', TONE_TEXT[countdownTone(seconds)])}>
      {seconds === 0 ? 'Expiring…' : formatClock(seconds)}
    </span>
  );
};

/** Circular countdown for the order header (amber < 2 min, rose < 30 s). */
export const ExpiryRing = ({
  deadline,
  totalSeconds,
}: {
  readonly deadline: number;
  readonly totalSeconds: number;
}) => {
  const seconds = useCountdown(deadline);
  const tone = countdownTone(seconds);
  const r = 26;
  const circumference = 2 * Math.PI * r;
  const fraction = totalSeconds > 0 ? Math.min(1, seconds / totalSeconds) : 0;
  // Announce milestones, not every second.
  const milestone =
    seconds === 0
      ? 'Time is up'
      : seconds <= 30
        ? 'Less than 30 seconds left to pay'
        : seconds <= 120
          ? 'Less than 2 minutes left to pay'
          : null;
  return (
    <div className="flex items-center gap-3">
      <div className="relative size-16">
        <svg viewBox="0 0 64 64" className="size-16 -rotate-90" aria-hidden>
          <circle cx="32" cy="32" r={r} className="stroke-muted fill-none" strokeWidth="6" />
          <circle
            cx="32"
            cy="32"
            r={r}
            className={cn(
              'fill-none transition-[stroke-dashoffset] duration-1000 ease-linear motion-reduce:transition-none',
              TONE_STROKE[tone],
            )}
            strokeWidth="6"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={circumference * (1 - fraction)}
          />
        </svg>
        <span
          className={cn(
            'absolute inset-0 grid place-items-center font-mono text-sm font-semibold tabular-nums',
            TONE_TEXT[tone],
          )}
        >
          {formatClock(seconds)}
        </span>
      </div>
      <div className="text-sm">
        <p className="font-medium">Time left to pay</p>
        <p className="text-muted-foreground text-xs">Unpaid orders expire automatically.</p>
      </div>
      <span className="sr-only" aria-live="polite">
        {milestone}
      </span>
    </div>
  );
};
