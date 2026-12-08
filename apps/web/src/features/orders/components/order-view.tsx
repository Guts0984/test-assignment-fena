'use client';

import type { OrderDetail } from '@fena/contracts';
import { formatMoney, formatVatRate } from '@fena/domain';
import { useQueryClient } from '@tanstack/react-query';
import { Loader2, Mail } from 'lucide-react';
import Link from 'next/link';
import { useEffect } from 'react';
import { PaymentSimulator, RefundCard } from '@/features/payments';
import { ProductArt } from '@/shared/components/product-art';
import { useCountdown } from '@/shared/hooks/use-countdown';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/shared/ui/breadcrumb';
import { Separator } from '@/shared/ui/separator';
import { orderKey, type Received, useOrder } from '../api/orders';
import { localDeadline } from '../model/expiry';
import { isUnpaid } from '../model/status-meta';
import { ExpiryRing } from './expiry-countdown';
import { OrderTimeline } from './order-timeline';
import { StatusBadges } from './status-badges';

const created = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeStyle: 'short' });

const EMAIL_COPY = {
  queued: 'Queued',
  sending: 'Sending…',
  retrying: 'Retrying',
  sent: 'Sent',
  failed: 'Failed',
} as const;

const Card = ({
  title,
  children,
}: {
  readonly title: string;
  readonly children: React.ReactNode;
}) => (
  <section className="bg-card rounded-2xl border p-4 md:p-6">
    <h2 className="text-lg font-medium">{title}</h2>
    <div className="mt-4">{children}</div>
  </section>
);

/** When the countdown hits zero, re-read the order (in case the SSE event is late). */
const useRefetchAtDeadline = (deadline: number, active: boolean, refetch: () => void) => {
  const seconds = useCountdown(active ? deadline : null);
  useEffect(() => {
    if (!active || seconds > 0) return undefined;
    const id = setTimeout(refetch, 1500);
    return () => {
      clearTimeout(id);
    };
  }, [active, seconds, refetch]);
};

export const OrderView = ({
  initial,
  paymentWindowSeconds,
  mailpitUrl,
}: {
  readonly initial: OrderDetail;
  readonly paymentWindowSeconds: number;
  readonly mailpitUrl: string | null;
}) => {
  const queryClient = useQueryClient();
  const query = useOrder(initial);
  const { data: order, receivedAt } = query.data;
  const unpaid = isUnpaid(order.paymentStatus);
  const deadline = localDeadline(order.expiresAt, order.serverTime, receivedAt);
  useRefetchAtDeadline(deadline, unpaid, () => void query.refetch());

  const onUpdated = (updated: OrderDetail) => {
    queryClient.setQueryData<Received<OrderDetail>>(orderKey(order.id), {
      data: updated,
      receivedAt: Date.now(),
    });
    void queryClient.invalidateQueries({ queryKey: ['orders'] });
  };

  return (
    <div className="grid gap-6 md:gap-8">
      <div className="grid gap-4">
        <Breadcrumb>
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink asChild>
                <Link href="/orders">Orders</Link>
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage className="font-mono">{order.number}</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="grid gap-2">
            <h1 className="text-2xl/8 font-semibold tracking-tight md:text-3xl">
              Order <span className="font-mono">{order.number}</span>
            </h1>
            <p className="text-muted-foreground text-sm">
              Placed {created.format(new Date(order.createdAt))}
            </p>
            <div aria-live="polite">
              <StatusBadges orderStatus={order.orderStatus} paymentStatus={order.paymentStatus} />
            </div>
          </div>
          {unpaid && <ExpiryRing deadline={deadline} totalSeconds={paymentWindowSeconds} />}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_360px] lg:items-start">
        <div className="grid gap-6">
          <Card title="Items">
            <ul className="divide-y">
              {order.lines.map((l) => (
                <li key={l.productId} className="flex items-center gap-3 py-3 first:pt-0">
                  <ProductArt
                    productId={l.productId}
                    category={l.category}
                    className="size-12 shrink-0 rounded-lg"
                    iconClassName="size-5"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{l.name}</p>
                    <p className="text-muted-foreground font-mono text-xs tabular-nums">
                      {l.quantity} × {formatMoney(l.unitPriceMinor, order.currency)}
                      {l.discountMinor > 0 && ` · −${formatMoney(l.discountMinor, order.currency)}`}
                    </p>
                  </div>
                  <p className="font-mono text-sm tabular-nums">
                    {formatMoney(l.totalMinor, order.currency)}
                  </p>
                </li>
              ))}
            </ul>
            <Separator className="my-4" />
            <dl className="grid gap-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Subtotal (ex. VAT)</dt>
                <dd className="font-mono tabular-nums">
                  {formatMoney(order.subtotalMinor, order.currency)}
                </dd>
              </div>
              {order.discountMinor > 0 && (
                <div className="text-success flex justify-between">
                  <dt>Discount{order.coupon !== null && ` (${order.coupon.code})`}</dt>
                  <dd className="font-mono tabular-nums">
                    −{formatMoney(order.discountMinor, order.currency)}
                  </dd>
                </div>
              )}
              <div className="flex justify-between">
                <dt className="text-muted-foreground">VAT ({formatVatRate(order.vatRateBp)})</dt>
                <dd className="font-mono tabular-nums">
                  {formatMoney(order.vatMinor, order.currency)}
                </dd>
              </div>
              <Separator className="my-1" />
              <div className="flex items-baseline justify-between">
                <dt className="font-medium">Total</dt>
                <dd className="font-mono text-xl font-semibold tabular-nums">
                  {formatMoney(order.totalMinor, order.currency)}
                </dd>
              </div>
            </dl>
          </Card>
          <Card title="Timeline">
            <OrderTimeline order={order} />
          </Card>
        </div>

        <aside className="grid gap-4 lg:sticky lg:top-24">
          {order.actions.canPay && <PaymentSimulator order={order} onUpdated={onUpdated} />}
          {order.actions.canRefund && <RefundCard order={order} onUpdated={onUpdated} />}
          {order.paymentStatus === 'refund_pending' && (
            <section
              className="bg-card flex items-start gap-3 rounded-2xl border p-4 md:p-6"
              role="status"
            >
              <Loader2
                className="text-info mt-0.5 size-5 animate-spin motion-reduce:animate-none"
                aria-hidden
              />
              <div>
                <h2 className="font-medium">Refund in progress</h2>
                <p className="text-muted-foreground text-sm">
                  {formatMoney(order.totalMinor, order.currency)} is on its way back. This page
                  updates by itself.
                </p>
              </div>
            </section>
          )}
          {order.emailNotification !== null && (
            <section className="bg-card grid gap-2 rounded-2xl border p-4 text-sm md:p-6">
              <h2 className="flex items-center gap-2 font-medium">
                <Mail className="size-4" aria-hidden /> Confirmation email
              </h2>
              <p>
                {EMAIL_COPY[order.emailNotification.status]}
                <span className="text-muted-foreground">
                  {' '}
                  · {order.emailNotification.attempts}{' '}
                  {order.emailNotification.attempts === 1 ? 'attempt' : 'attempts'} · to{' '}
                  {order.email}
                </span>
              </p>
              {order.emailNotification.lastError !== null &&
                order.emailNotification.status !== 'sent' && (
                  <p className="text-muted-foreground text-xs">
                    Last error: {order.emailNotification.lastError}
                  </p>
                )}
              {mailpitUrl !== null && (
                <a
                  href={mailpitUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-primary text-xs underline-offset-4 hover:underline"
                >
                  Open Mailpit (demo inbox)
                </a>
              )}
            </section>
          )}
        </aside>
      </div>
    </div>
  );
};
