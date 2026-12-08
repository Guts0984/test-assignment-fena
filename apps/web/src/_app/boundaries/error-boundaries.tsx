'use client';

import { RotateCw, TriangleAlert } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/shared/ui/button';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/shared/ui/empty';
import '../styles/globals.css';

type ErrorProps = {
  readonly error: Error & { digest?: string };
  readonly reset: () => void;
};

const ErrorCard = ({
  error,
  reset,
  title,
  description,
  homeLink = false,
}: ErrorProps & {
  readonly title: string;
  readonly description: string;
  readonly homeLink?: boolean;
}) => (
  <Empty role="alert" className="max-w-md">
    <EmptyHeader>
      <EmptyMedia variant="icon" className="text-destructive-ink">
        <TriangleAlert aria-hidden />
      </EmptyMedia>
      <EmptyTitle>
        <h1>{title}</h1>
      </EmptyTitle>
      <EmptyDescription>{description}</EmptyDescription>
      {error.digest !== undefined && (
        <p className="text-muted-foreground font-mono text-xs">Ref: {error.digest}</p>
      )}
    </EmptyHeader>
    <EmptyContent className="flex-row justify-center">
      <Button onClick={reset}>
        <RotateCw aria-hidden /> Try again
      </Button>
      {homeLink && (
        <Button asChild variant="outline">
          <Link href="/">Go to shop</Link>
        </Button>
      )}
    </EmptyContent>
  </Empty>
);

const FullPage = ({ children }: { readonly children: React.ReactNode }) => (
  <main className="grid min-h-[60dvh] place-items-center px-4">{children}</main>
);

/** Pages outside the shop (login). */
export const RootError = (props: ErrorProps) => (
  <FullPage>
    <ErrorCard
      {...props}
      title="Something went wrong"
      description="Please try again. If it keeps happening, quote the reference below."
    />
  </FullPage>
);

/** Inside the shop: the header (cart, nav) stays usable around it. */
export const ShopError = (props: ErrorProps) => (
  <div className="grid min-h-[50dvh] place-items-center">
    <ErrorCard
      {...props}
      title="This page couldn’t load"
      description="The shop may be busy. Try again — your cart is safe."
      homeLink
    />
  </div>
);

/** The root layout itself failed: this replaces it, so it renders its own <html> and <body>. */
export const GlobalError = (props: ErrorProps) => (
  <html lang="en-GB">
    <body className="min-h-dvh font-sans">
      <FullPage>
        <ErrorCard
          {...props}
          title="Something went wrong"
          description="Please reload the page. If it keeps happening, quote the reference below."
        />
      </FullPage>
    </body>
  </html>
);
