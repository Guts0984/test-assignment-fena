import { SearchX } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/shared/ui/button';

const NotFound = () => (
  <main className="grid min-h-[60dvh] place-items-center px-4">
    <div className="max-w-md text-center">
      <SearchX className="text-muted-foreground mx-auto size-10" aria-hidden />
      <h1 className="mt-4 text-xl font-semibold">Page not found</h1>
      <p className="text-muted-foreground mt-1 text-sm">
        The page you&apos;re looking for doesn&apos;t exist or isn&apos;t yours.
      </p>
      <Button asChild className="mt-6">
        <Link href="/">Back to the shop</Link>
      </Button>
    </div>
  </main>
);

export default NotFound;
