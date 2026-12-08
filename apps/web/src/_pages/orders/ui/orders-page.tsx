import { createLoader, type SearchParams } from 'nuqs/server';
import { ORDERS_PAGE_SIZE, orderFilterParsers } from '@/entities/order';
import { OrdersList } from './orders-list';
import { listOrders, requestContext } from '@/shared/api/index.server';
import { PageHeader } from '@/shared/ui/page-header';

const loadFilters = createLoader(orderFilterParsers);

export const OrdersPage = async ({
  searchParams,
}: {
  readonly searchParams: Promise<SearchParams>;
}) => {
  const { status } = await loadFilters(searchParams);
  const page = await listOrders(await requestContext(), {
    limit: ORDERS_PAGE_SIZE,
    ...(status === null ? {} : { status }),
  });
  if (!page.ok) throw new Error(page.error.body.error.message);
  return (
    <section className="grid gap-6 md:gap-8">
      <PageHeader title="Orders" description="Track payments, refunds and confirmations live." />
      <OrdersList initial={{ status, page: page.value }} />
    </section>
  );
};
