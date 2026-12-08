import type { ReactNode } from 'react';
import { cn } from '@/shared/lib/cn';

export const SectionCard = ({
  title,
  description,
  children,
  className,
  invalid = false,
}: {
  readonly title: string;
  readonly description?: ReactNode;
  readonly children: ReactNode;
  readonly className?: string;
  readonly invalid?: boolean;
}) => (
  <section
    className={cn(
      'bg-card rounded-2xl border p-4 md:p-6',
      invalid && 'border-destructive/50',
      className,
    )}
  >
    <h2 className="text-lg font-medium">{title}</h2>
    {description !== undefined && (
      <p className="text-muted-foreground mt-0.5 text-sm">{description}</p>
    )}
    <div className="mt-4">{children}</div>
  </section>
);
