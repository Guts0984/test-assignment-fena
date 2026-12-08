// @vitest-environment jsdom
import type { OrderDetail } from '@fena/contracts';
import { anOrder } from '../../../../test/fixtures/order';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { TooltipProvider } from '@/shared/ui/tooltip';
import { OrderView } from './order-view';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));

const now = '2026-12-08T10:00:00.000Z';
const base = anOrder();

const view = (order: OrderDetail) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <TooltipProvider>
        <OrderView initial={order} paymentWindowSeconds={600} mailpitUrl={null} />
      </TooltipProvider>
    </QueryClientProvider>,
  );

describe('OrderView actions come from the API `actions` [R-PAY-*, R-REF-1]', () => {
  it('unpaid: payment simulator and countdown, no refund', () => {
    view(base);
    expect(screen.getByRole('button', { name: 'Simulate successful payment' })).toBeEnabled();
    expect(screen.getByText('Time left to pay')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Request full refund/ })).not.toBeInTheDocument();
  });

  it('failed attempt: shows the reason and still allows a retry', () => {
    view({
      ...base,
      paymentStatus: 'failed',
      paymentAttempts: [
        { id: 'a1', outcome: 'failure', failureReason: 'insufficient_funds', createdAt: now },
      ],
    });
    expect(screen.getByText('Payment failed: insufficient funds')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Simulate successful payment' })).toBeEnabled();
  });

  it('paid: refund only; refund pending: progress, no actions; expired: nothing to do', () => {
    const { unmount } = view({
      ...base,
      orderStatus: 'confirmed',
      paymentStatus: 'paid',
      actions: { canPay: false, canRefund: true },
    });
    expect(screen.getByRole('button', { name: /Request full refund/ })).toBeInTheDocument();
    expect(screen.queryByText('Time left to pay')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Simulate/ })).not.toBeInTheDocument();
    unmount();

    const pending = view({
      ...base,
      orderStatus: 'confirmed',
      paymentStatus: 'refund_pending',
      actions: { canPay: false, canRefund: false },
    });
    expect(screen.getByText('Refund in progress')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /refund|Simulate/i })).not.toBeInTheDocument();
    pending.unmount();

    view({
      ...base,
      orderStatus: 'cancelled',
      paymentStatus: 'expired',
      actions: { canPay: false, canRefund: false },
    });
    expect(screen.getAllByText('Expired').length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: /refund|Simulate/i })).not.toBeInTheDocument();
  });
});
