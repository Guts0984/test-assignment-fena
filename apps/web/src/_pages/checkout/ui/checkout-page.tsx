import { CheckoutForm } from './checkout-form';
import { checkoutView, requestContext } from '@/shared/api/index.server';
import { serverEnv } from '@/shared/config';
import { PageHeader } from '@/shared/ui/page-header';

export const CheckoutPage = async () => {
  const view = await checkoutView(await requestContext());
  if (!view.ok) throw new Error(view.error.body.error.message);
  return (
    <div className="grid gap-6 md:gap-8">
      <PageHeader title="Checkout" description="Review your order, pick a coupon and place it." />
      <CheckoutForm
        customer={view.value.customer}
        coupons={view.value.coupons}
        paymentWindowSeconds={serverEnv().PAYMENT_TTL_SECONDS}
      />
    </div>
  );
};
