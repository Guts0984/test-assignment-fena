import { CheckoutForm } from '@/features/checkout';
import { checkoutView } from '@/features/checkout/server';
import { requestContext } from '@/shared/bff/request-context';
import { serverEnv } from '@/shared/config/env';
import { PageHeader } from '@/shared/components/page-header';

const CheckoutPage = async () => {
  const view = await checkoutView(await requestContext());
  if (!view.ok) throw new Error(view.error.body.error.message);
  return (
    <div className="grid gap-6 md:gap-8">
      <PageHeader title="Checkout" description="Review your order, pick a coupon and place it." />
      <CheckoutForm
        customer={view.value.customer}
        coupons={view.value.coupons}
        paymentWindowMinutes={Math.max(1, Math.round(serverEnv().PAYMENT_TTL_SECONDS / 60))}
      />
    </div>
  );
};

export default CheckoutPage;
