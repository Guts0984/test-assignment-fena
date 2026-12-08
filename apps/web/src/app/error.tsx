'use client';

import { RotateCw, TriangleAlert } from 'lucide-react';
import { Button } from '@/shared/ui/button';

const ErrorPage = ({
  error,
  reset,
}: {
  readonly error: Error & { digest?: string };
  readonly reset: () => void;
}) => (
  <main className="grid min-h-[60dvh] place-items-center px-4">
    <div className="bg-card max-w-md rounded-2xl border p-8 text-center">
      <TriangleAlert className="text-destructive-ink mx-auto size-8" aria-hidden />
      <h1 className="mt-4 text-lg font-semibold">Something went wrong</h1>
      <p className="text-muted-foreground mt-1 text-sm">
        Please try again. If it keeps happening, quote the reference below.
      </p>
      {error.digest !== undefined && (
        <p className="text-muted-foreground mt-3 font-mono text-xs">Ref: {error.digest}</p>
      )}
      <Button className="mt-6" onClick={reset}>
        <RotateCw /> Try again
      </Button>
    </div>
  </main>
);

export default ErrorPage;
