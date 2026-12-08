import { PageHeader } from '@/shared/components/page-header';

// Order detail (status, payment simulator, timeline) arrives in Block 15.
const OrderPage = async ({ params }: PageProps<'/orders/[id]'>) => {
  const { id } = await params;
  return <PageHeader title="Order" description={id} />;
};

export default OrderPage;
