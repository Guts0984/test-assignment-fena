import { ProductGridSkeleton } from '@/features/catalog';
import { Skeleton } from '@/shared/ui/skeleton';

const ShopLoading = () => (
  <div className="grid gap-6 md:gap-8" aria-busy="true">
    <div className="grid gap-2">
      <Skeleton className="h-8 w-32" />
      <Skeleton className="h-4 w-80 max-w-full" />
    </div>
    <Skeleton className="h-10 w-full max-w-md" />
    <ProductGridSkeleton />
  </div>
);

export default ShopLoading;
