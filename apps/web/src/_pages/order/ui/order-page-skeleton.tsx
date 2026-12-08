import { Skeleton } from '@/shared/ui/skeleton';

export const OrderPageSkeleton = () => (
  <div className="grid gap-6 md:gap-8" aria-busy="true">
    <div className="grid gap-3">
      <Skeleton className="h-4 w-40" />
      <Skeleton className="h-9 w-64" />
      <Skeleton className="h-6 w-56" />
    </div>
    <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
      <div className="grid gap-6">
        <Skeleton className="h-72 rounded-2xl" />
        <Skeleton className="h-56 rounded-2xl" />
      </div>
      <Skeleton className="h-80 rounded-2xl" />
    </div>
  </div>
);
