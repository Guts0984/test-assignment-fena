import { orderIdSchema } from '@fena/contracts';
import { notFound } from 'next/navigation';
import { OrderView } from '@/features/orders';
import { getOrder } from '@/features/orders/server';
import { requestContext } from '@/shared/bff/request-context';
import { serverEnv } from '@/shared/config/env';

const OrderPage = async ({ params }: PageProps<'/orders/[id]'>) => {
  const id = orderIdSchema.safeParse((await params).id);
  if (!id.success) notFound();
  const order = await getOrder(await requestContext(), id.data);
  if (!order.ok) {
    // Someone else's order is a 404 too (no existence leak).
    if (order.error.status === 404) notFound();
    throw new Error(order.error.body.error.message);
  }
  const env = serverEnv();
  return (
    <OrderView
      initial={order.value}
      paymentWindowSeconds={env.PAYMENT_TTL_SECONDS}
      mailpitUrl={env.MAILPIT_PUBLIC_URL ?? null}
    />
  );
};

export default OrderPage;
