import { PackageX } from 'lucide-react';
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

export const ProductNotFound = () => (
  <Empty className="mx-auto max-w-md">
    <EmptyHeader>
      <EmptyMedia variant="icon">
        <PackageX aria-hidden />
      </EmptyMedia>
      <EmptyTitle>
        <h1>Product not found</h1>
      </EmptyTitle>
      <EmptyDescription>It may have been removed from the catalogue.</EmptyDescription>
    </EmptyHeader>
    <EmptyContent>
      <Button asChild variant="outline">
        <Link href="/">Back to the shop</Link>
      </Button>
    </EmptyContent>
  </Empty>
);
