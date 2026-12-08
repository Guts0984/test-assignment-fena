import { SearchX } from 'lucide-react';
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

export const NotFoundPage = () => (
  <main className="grid min-h-[60dvh] place-items-center px-4">
    <Empty className="max-w-md">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <SearchX aria-hidden />
        </EmptyMedia>
        <EmptyTitle>
          <h1>Page not found</h1>
        </EmptyTitle>
        <EmptyDescription>
          The page you’re looking for doesn’t exist or isn’t yours.
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button asChild variant="outline">
          <Link href="/">Back to the shop</Link>
        </Button>
      </EmptyContent>
    </Empty>
  </main>
);
