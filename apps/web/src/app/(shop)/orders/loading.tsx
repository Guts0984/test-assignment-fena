import { Skeleton } from '@/shared/ui/skeleton';

const OrdersLoading = () => (
  <div className="grid gap-6 md:gap-8" aria-busy="true">
    <div className="grid gap-2">
      <Skeleton className="h-8 w-32" />
      <Skeleton className="h-4 w-72 max-w-full" />
    </div>
    <Skeleton className="h-9 w-full max-w-lg" />
    <div className="grid gap-3">
      {Array.from({ length: 5 }, (_, i) => (
        <Skeleton key={i} className="h-16 w-full rounded-xl" />
      ))}
    </div>
  </div>
);

export default OrdersLoading;
