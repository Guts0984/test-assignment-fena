import { PackageX } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/shared/ui/button';

const OrderNotFound = () => (
  <div className="bg-card mx-auto flex max-w-md flex-col items-center gap-3 rounded-2xl border px-6 py-16 text-center">
    <div className="bg-muted grid size-14 place-items-center rounded-full">
      <PackageX className="text-muted-foreground size-6" aria-hidden />
    </div>
    <h1 className="text-lg font-medium">Order not found</h1>
    <p className="text-muted-foreground text-sm">It doesn’t exist or isn’t on your account.</p>
    <Button asChild variant="outline">
      <Link href="/orders">Back to orders</Link>
    </Button>
  </div>
);

export default OrderNotFound;
