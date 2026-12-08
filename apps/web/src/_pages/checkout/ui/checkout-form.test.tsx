import type { CouponView, CustomerView } from '@fena/api-schema';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { CartProvider } from '@/entities/cart';
import { server } from '@test/setup';
import { renderWithProviders } from '@test/dom-setup';
import { CheckoutForm } from './checkout-form';

const customer: CustomerView = {
  id: 'cus_alice',
  name: 'Alice Morgan',
  email: 'alice@example.com',
  deliveryCountry: 'GB',
  orderCurrency: 'GBP',
  completedOrdersCount: 0,
  abandonedOrdersCount: 0,
};
const coupons: CouponView[] = [
  { code: 'SOFA20', discountPercentage: 20, category: 'furniture', status: 'available' },
];
const quote = {
  currency: 'GBP',
  deliveryCountry: 'GB',
  vatRateBp: 2000,
  lines: [
    {
      productId: 'prd_headphones',
      name: 'Headphones',
      category: 'electronics',
      unitPriceMinor: 10000,
      quantity: 1,
      netMinor: 10000,
      discountMinor: 0,
      vatMinor: 2000,
      totalMinor: 12000,
      couponApplied: false,
    },
  ],
  subtotalMinor: 10000,
  discountMinor: 0,
  vatMinor: 2000,
  totalMinor: 12000,
  coupon: null,
  warnings: [],
};

const orderKeys: (string | null)[] = [];
beforeEach(() => {
  orderKeys.length = 0;
  server.use(
    http.post('*/api/orders/quote', () => HttpResponse.json(quote)),
    http.post('*/api/orders', async ({ request }) => {
      orderKeys.push(request.headers.get('idempotency-key'));
      await delay(150);
      return HttpResponse.json(
        { error: { code: 'EMAIL_MISMATCH', message: 'Email mismatch' }, requestId: 'r1' },
        { status: 422 },
      );
    }),
  );
  window.localStorage.setItem(
    'fena.cart.cus_alice',
    JSON.stringify({
      lines: [
        {
          productId: 'prd_headphones',
          name: 'Headphones',
          category: 'electronics',
          currency: 'GBP',
          unitPriceMinor: 10000,
          maxQuantity: 20,
          quantity: 1,
        },
      ],
    }),
  );
});

const renderCheckout = () =>
  renderWithProviders(
    <CartProvider customerId="cus_alice" currency="GBP">
      <CheckoutForm customer={customer} coupons={coupons} paymentWindowSeconds={600} />
    </CartProvider>,
  );

describe('CheckoutForm', () => {
  it('shows why a category coupon is not applicable to this cart [R-CPN-3]', async () => {
    renderCheckout();
    expect(await screen.findByText('No furniture items in your cart')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /SOFA20/ })).toBeDisabled();
    // Let the live quote settle so nothing resolves after the test environment is gone.
    expect((await screen.findAllByText('£120.00', {}, { timeout: 3000 })).length).toBeGreaterThan(
      0,
    );
  });

  it('disables submit while pending (one request, one key) and maps EMAIL_MISMATCH to the email field', async () => {
    const user = userEvent.setup();
    renderCheckout();
    const email = await screen.findByLabelText('Email');
    await user.clear(email);
    await user.type(email, 'someone.else@example.com');
    const submit = await screen.findByRole('button', { name: 'Place order' });
    await waitFor(() => {
      expect(submit).toBeEnabled();
    });

    await user.click(submit);
    expect(screen.getByRole('button', { name: /Placing order/ })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: /Placing order/ }));

    expect(
      await screen.findByText('Use the email on your account (alice@example.com).'),
    ).toBeInTheDocument();
    expect(orderKeys).toHaveLength(1);
    expect(orderKeys[0]).toMatch(/^[0-9a-f-]{36}$/);
  });
});
