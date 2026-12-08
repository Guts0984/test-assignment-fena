import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { server } from '@test/setup';
import { renderWithProviders } from '@test/dom-setup';
import { anOrder } from './order.fixture';
import { PaymentSimulator } from './payment-simulator';

const order = anOrder();

describe('PaymentSimulator', () => {
  it('a coupon used meanwhile tells the customer to re-order without it, not "try again" [R-CPN-5]', async () => {
    server.use(
      http.post('*/api/orders/:id/payments', () =>
        HttpResponse.json(
          { error: { code: 'COUPON_ALREADY_USED', message: 'Coupon used' }, requestId: 'r1' },
          { status: 409 },
        ),
      ),
    );
    renderWithProviders(<PaymentSimulator order={order} onUpdated={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Simulate successful payment' }));
    expect(await screen.findByText(/Place a new order without the coupon/)).toBeInTheDocument();
    expect(screen.queryByText(/try again/i)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to the shop' })).toHaveAttribute('href', '/');
  });
});
