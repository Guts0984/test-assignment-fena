import type { ReactNode } from 'react';

export const PageHeader = ({
  title,
  description,
  children,
}: {
  readonly title: string;
  readonly description?: ReactNode;
  readonly children?: ReactNode;
}) => (
  <div className="flex flex-col gap-1 md:flex-row md:items-end md:justify-between">
    <div>
      <h1 className="text-2xl/8 font-semibold tracking-tight md:text-3xl">{title}</h1>
      {description !== undefined && (
        <p className="text-muted-foreground mt-1 text-sm">{description}</p>
      )}
    </div>
    {children}
  </div>
);
