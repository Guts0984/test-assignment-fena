// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { anOrder } from '../../../../test/fixtures/order';
import { PaymentSimulator } from './payment-simulator';

const server = setupServer(
  http.post('*/api/orders/:id/payments', () =>
    HttpResponse.json(
      { error: { code: 'COUPON_ALREADY_USED', message: 'Coupon used' }, requestId: 'r1' },
      { status: 409 },
    ),
  ),
);
beforeAll(() => {
  server.listen();
});
afterAll(() => {
  server.close();
});

const order = anOrder();

describe('PaymentSimulator', () => {
  it('a coupon used meanwhile tells the customer to re-order without it, not "try again" [R-CPN-5]', async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <PaymentSimulator order={order} onUpdated={vi.fn()} />
      </QueryClientProvider>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Simulate successful payment' }));
    expect(await screen.findByText(/Place a new order without the coupon/)).toBeInTheDocument();
    expect(screen.queryByText(/try again/i)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to the shop' })).toHaveAttribute('href', '/');
  });
});
