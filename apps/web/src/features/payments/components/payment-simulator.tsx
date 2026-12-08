'use client';

import { type OrderDetail, PAYMENT_FAILURE_REASONS } from '@fena/contracts';
import { CheckCircle2, CreditCard, Loader2, XCircle } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';
import { isApiError } from '@/shared/api/client';
import { Alert, AlertDescription, AlertTitle } from '@/shared/ui/alert';
import { Button } from '@/shared/ui/button';
import { Label } from '@/shared/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select';
import { usePayOrder } from '../api/payments';

type FailureReason = (typeof PAYMENT_FAILURE_REASONS)[number];

export const FAILURE_LABEL: Readonly<Record<FailureReason, string>> = {
  card_declined: 'Card declined',
  insufficient_funds: 'Insufficient funds',
  authentication_failed: 'Authentication failed',
};

const PAY_ERROR: Partial<Record<string, string>> = {
  ORDER_EXPIRED: 'This order expired before the payment went through.',
  ORDER_NOT_PAYABLE: 'This order can no longer be paid.',
  // R-CPN-5: paying again can't succeed — the coupon is gone; guide to a fresh order.
  COUPON_ALREADY_USED:
    'This order’s coupon was just used on another order, so it can’t be paid. Place a new order without the coupon — this one will expire on its own.',
};

/** Sandbox: the customer chooses the payment outcome [R-PAY-1]. */
export const PaymentSimulator = ({
  order,
  onUpdated,
}: {
  readonly order: OrderDetail;
  readonly onUpdated: (order: OrderDetail) => void;
}) => {
  const [reason, setReason] = useState<FailureReason>('card_declined');
  const pay = usePayOrder(order.id, (updated) => {
    onUpdated(updated);
    if (updated.paymentStatus === 'paid') toast.success(`Payment received for ${updated.number}`);
  });
  const lastFailure =
    order.paymentAttempts.filter((a) => a.outcome === 'failure').at(-1)?.failureReason ?? null;
  const pending = pay.isPending ? pay.variables.vars.outcome : null;
  const error = pay.isError
    ? ((isApiError(pay.error) ? PAY_ERROR[pay.error.code] : undefined) ??
      'The payment could not be processed. Please try again.')
    : null;

  return (
    <section
      className="bg-card grid gap-4 rounded-2xl border p-4 md:p-6"
      aria-labelledby="pay-title"
    >
      <div className="flex items-center gap-2">
        <CreditCard className="text-primary-ink size-5" aria-hidden />
        <h2 id="pay-title" className="text-lg font-medium">
          Pay for this order
        </h2>
      </div>
      <p className="text-muted-foreground text-sm">
        This is a payment sandbox — choose the outcome.
      </p>

      {order.paymentStatus === 'failed' && lastFailure !== null && !pay.isPending && (
        <Alert variant="destructive" role="alert">
          <XCircle aria-hidden />
          <AlertTitle>Payment failed: {FAILURE_LABEL[lastFailure].toLowerCase()}</AlertTitle>
          <AlertDescription>You can try again until the timer runs out.</AlertDescription>
        </Alert>
      )}
      {error !== null && (
        <Alert variant="destructive" role="alert">
          <AlertDescription>
            {error}
            {isApiError(pay.error) && pay.error.code === 'COUPON_ALREADY_USED' && (
              <Link href="/" className="mt-1 block font-medium underline underline-offset-4">
                Back to the shop
              </Link>
            )}
          </AlertDescription>
        </Alert>
      )}

      <Button
        size="lg"
        disabled={pay.isPending}
        onClick={() => {
          pay.mutate({ outcome: 'success' });
        }}
      >
        {pending === 'success' ? (
          <Loader2 className="animate-spin" aria-hidden />
        ) : (
          <CheckCircle2 aria-hidden />
        )}
        Simulate successful payment
      </Button>

      <div className="grid gap-2">
        <Label htmlFor="failure-reason" className="text-muted-foreground text-xs">
          Failure reason
        </Label>
        <div className="flex gap-2">
          <Select
            value={reason}
            onValueChange={(v) => {
              const match = PAYMENT_FAILURE_REASONS.find((r) => r === v);
              if (match !== undefined) setReason(match);
            }}
            disabled={pay.isPending}
          >
            <SelectTrigger id="failure-reason" className="h-10 flex-1">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PAYMENT_FAILURE_REASONS.map((r) => (
                <SelectItem key={r} value={r}>
                  {FAILURE_LABEL[r]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            variant="outline"
            className="border-destructive/40 text-destructive-ink hover:bg-destructive/10 hover:text-destructive-ink h-10"
            disabled={pay.isPending}
            onClick={() => {
              pay.mutate({ outcome: 'failure', failureReason: reason });
            }}
          >
            {pending === 'failure' ? (
              <Loader2 className="animate-spin" aria-hidden />
            ) : (
              <XCircle aria-hidden />
            )}
            Simulate failure
          </Button>
        </div>
      </div>
    </section>
  );
};
