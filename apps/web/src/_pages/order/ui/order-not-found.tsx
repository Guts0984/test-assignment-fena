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

export const OrderNotFound = () => (
  <Empty className="mx-auto max-w-md">
    <EmptyHeader>
      <EmptyMedia variant="icon">
        <PackageX aria-hidden />
      </EmptyMedia>
      <EmptyTitle>
        <h1>Order not found</h1>
      </EmptyTitle>
      <EmptyDescription>It doesn’t exist or isn’t on your account.</EmptyDescription>
    </EmptyHeader>
    <EmptyContent>
      <Button asChild variant="outline">
        <Link href="/orders">Back to orders</Link>
      </Button>
    </EmptyContent>
  </Empty>
);
