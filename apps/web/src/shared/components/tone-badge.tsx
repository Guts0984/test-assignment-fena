import type { ReactNode } from 'react';
import { cn } from '@/shared/lib/cn';

export type BadgeTone = 'success' | 'warning' | 'info' | 'destructive' | 'muted';

const TONE_CLASS: Readonly<Record<BadgeTone, string>> = {
  success: 'bg-success/12 text-success-ink border-success/25',
  warning: 'bg-warning/18 text-warning-ink border-warning/40',
  info: 'bg-info/12 text-info-ink border-info/25',
  destructive: 'bg-destructive/10 text-destructive-ink border-destructive/25',
  muted: 'bg-muted text-muted-ink border-border',
};

/** Soft status pill; meaning is always icon + text, never colour alone. */
export const ToneBadge = ({
  tone,
  icon,
  children,
  className,
}: {
  readonly tone: BadgeTone;
  readonly icon?: ReactNode;
  readonly children: ReactNode;
  readonly className?: string;
}) => (
  <span
    className={cn(
      'inline-flex w-fit items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap [&>svg]:size-3',
      TONE_CLASS[tone],
      className,
    )}
  >
    {icon}
    {children}
  </span>
);
