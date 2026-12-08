import { Skeleton } from '@/shared/ui/skeleton';

const Loading = () => (
  <div className="flex flex-col gap-6" aria-busy="true" aria-label="Loading">
    <Skeleton className="h-9 w-40" />
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: 6 }, (_, i) => (
        <Skeleton key={i} className="h-64 rounded-2xl" />
      ))}
    </div>
  </div>
);

export default Loading;
