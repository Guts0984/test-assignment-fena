'use client';

import { RotateCw, TriangleAlert } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/shared/ui/button';

/** Errors inside the shop keep the header (cart, nav) usable. */
const ShopError = ({
  error,
  reset,
}: {
  readonly error: Error & { digest?: string };
  readonly reset: () => void;
}) => (
  <div className="grid min-h-[50dvh] place-items-center">
    <div role="alert" className="bg-card max-w-md rounded-2xl border p-8 text-center">
      <TriangleAlert className="text-destructive-ink mx-auto size-8" aria-hidden />
      <h1 className="mt-4 text-lg font-semibold">This page couldn’t load</h1>
      <p className="text-muted-foreground mt-1 text-sm">
        The shop may be busy. Try again — your cart is safe.
      </p>
      {error.digest !== undefined && (
        <p className="text-muted-foreground mt-3 font-mono text-xs">Ref: {error.digest}</p>
      )}
      <div className="mt-6 flex justify-center gap-2">
        <Button onClick={reset}>
          <RotateCw aria-hidden /> Try again
        </Button>
        <Button asChild variant="outline">
          <Link href="/">Go to shop</Link>
        </Button>
      </div>
    </div>
  </div>
);

export default ShopError;
