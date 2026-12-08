import { createLoader, type SearchParams } from 'nuqs/server';
import { ORDERS_PAGE_SIZE, orderFilterParsers, OrdersList } from '@/features/orders';
import { listOrders } from '@/features/orders/server';
import { requestContext } from '@/shared/bff/request-context';
import { PageHeader } from '@/shared/components/page-header';

const loadFilters = createLoader(orderFilterParsers);

const OrdersPage = async ({ searchParams }: { readonly searchParams: Promise<SearchParams> }) => {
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

export default OrdersPage;
