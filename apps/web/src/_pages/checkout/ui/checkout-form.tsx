'use client';

import type { CouponView, CustomerView } from '@fena/api-schema';
import { ArrowLeft, ChevronDown, Loader2, ShoppingBag, Timer } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { z } from 'zod';
import {
  CartLine as CartLineItem,
  cartItems,
  stockNotice,
  useCart,
  useQuote,
} from '@/entities/cart';
import { isApiError } from '@/shared/api';
import { formatDuration } from '@/shared/lib/duration';
import { type IntentKey, keyForIntent } from '@/shared/lib/idempotency';
import { Alert, AlertDescription, AlertTitle } from '@/shared/ui/alert';
import { Button } from '@/shared/ui/button';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/shared/ui/empty';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import { useCreateOrder } from '../api/create-order';
import { couponOptions, couponRejection } from '../model/coupon-options';
import { type CheckoutError, checkoutErrorFor } from '../model/error-copy';
import { CouponPicker } from './coupon-picker';
import { DeliveryCard } from './delivery-card';
import { OrderSummary } from './order-summary';
import { SectionCard } from './section-card';

const emailSchema = z.email();

export const CheckoutForm = ({
  customer,
  coupons,
  paymentWindowSeconds,
}: {
  readonly customer: CustomerView;
  readonly coupons: readonly CouponView[];
  readonly paymentWindowSeconds: number;
}) => {
  const router = useRouter();
  const cart = useCart();
  const [email, setEmail] = useState(customer.email);
  const [couponCode, setCouponCode] = useState<string | null>(null);
  const [error, setError] = useState<CheckoutError | null>(null);
  const [intent, setIntent] = useState<IntentKey | null>(null);
  const createOrder = useCreateOrder();

  const items = [...cartItems(cart.state)];
  const quote = useQuote({ items, ...(couponCode === null ? {} : { couponCode }) });
  const q = items.length > 0 ? quote.data : undefined;
  const options = couponOptions(
    coupons,
    cart.state.lines.map((l) => l.category),
  );
  const emailValid = emailSchema.safeParse(email.trim()).success;
  const hasStockWarnings = (q?.warnings.length ?? 0) > 0;
  const couponError = (error?.field === 'coupon' ? error.message : null) ?? couponRejection(q);
  const canSubmit =
    items.length > 0 &&
    emailValid &&
    !hasStockWarnings &&
    couponRejection(q) === null &&
    !createOrder.isPending;

  const lineNotice = (productId: string): string | undefined => {
    const fromError = error?.lines[productId];
    if (fromError !== undefined) return fromError;
    const w = q?.warnings.find((x) => x.productId === productId);
    return w === undefined ? undefined : stockNotice(w.available);
  };

  const submit = (event: { readonly preventDefault: () => void }) => {
    event.preventDefault();
    if (!canSubmit) return;
    const body = {
      email: email.trim(),
      items,
      ...(couponCode === null ? {} : { couponCode }),
    };
    // Same payload retried → same key → the server creates one order.
    const next = keyForIntent(intent, body);
    setIntent(next);
    setError(null);
    createOrder.mutate(
      { body, key: next.key },
      {
        onSuccess: (order) => {
          setIntent(null);
          cart.clear();
          toast.success(`Order ${order.number} created`, {
            description: `You have ${formatDuration(paymentWindowSeconds)} to pay.`,
          });
          router.push(`/orders/${order.id}`);
        },
        onError: (e) => {
          setError(
            isApiError(e)
              ? checkoutErrorFor(e.code, e.details, customer.email)
              : checkoutErrorFor('INTERNAL_ERROR', undefined, customer.email),
          );
          if (isApiError(e) && e.code === 'INSUFFICIENT_STOCK') void quote.refetch();
        },
      },
    );
  };

  if (cart.state.lines.length === 0 && !createOrder.isSuccess) {
    return (
      <Empty className="mx-auto max-w-md">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <ShoppingBag aria-hidden />
          </EmptyMedia>
          <EmptyTitle>Your cart is empty</EmptyTitle>
          <EmptyDescription>Add something before checking out.</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button asChild variant="outline">
            <Link href="/">
              <ArrowLeft aria-hidden /> Back to the shop
            </Link>
          </Button>
        </EmptyContent>
      </Empty>
    );
  }

  const summary = <OrderSummary quote={q} currency={cart.currency} updating={quote.isFetching} />;

  return (
    <form
      onSubmit={submit}
      noValidate
      className="grid gap-6 lg:grid-cols-[1fr_380px] lg:items-start"
    >
      {/* Mobile: collapsible summary at the top. */}
      <details className="bg-card group rounded-2xl border p-4 lg:hidden">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 font-medium">
          Order summary
          <ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden />
        </summary>
        <div className="mt-4">{summary}</div>
      </details>

      <div className="grid gap-6">
        {error?.field === 'form' && (
          <Alert variant="destructive" role="alert">
            <AlertTitle>We couldn’t complete your order</AlertTitle>
            <AlertDescription>{error.message}</AlertDescription>
          </Alert>
        )}

        <SectionCard title="Contact" invalid={error?.field === 'email'}>
          <div className="grid gap-2">
            <Label htmlFor="checkout-email">Email</Label>
            <Input
              id="checkout-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (error?.field === 'email') setError(null);
              }}
              aria-invalid={error?.field === 'email' || !emailValid}
              aria-describedby="checkout-email-help"
              className="h-10"
            />
            <p
              id="checkout-email-help"
              role={error?.field === 'email' ? 'alert' : undefined}
              className={
                error?.field === 'email'
                  ? 'text-destructive-ink text-sm'
                  : 'text-muted-foreground text-xs'
              }
            >
              {error?.field === 'email' ? error.message : 'Must match your account email.'}
            </p>
          </div>
        </SectionCard>

        <DeliveryCard customer={customer} />

        <CouponPicker
          options={options}
          value={couponCode}
          onChange={(code) => {
            setCouponCode(code);
            if (error?.field === 'coupon') setError(null);
          }}
          error={couponError}
          disabled={createOrder.isPending}
        />

        <SectionCard
          title="Items"
          description={`${String(cart.count)} ${cart.count === 1 ? 'item' : 'items'}`}
          invalid={error?.field === 'items' || hasStockWarnings}
        >
          {error?.field === 'items' && (
            <p role="alert" className="text-destructive-ink mb-2 text-sm">
              {error.message}
            </p>
          )}
          <ul className="-my-4 divide-y">
            {cart.state.lines.map((line) => (
              <CartLineItem
                key={line.productId}
                line={line}
                notice={lineNotice(line.productId)}
                onQuantity={(n) => {
                  cart.setQuantity(line.productId, n);
                }}
                onRemove={() => {
                  cart.remove(line.productId);
                }}
              />
            ))}
          </ul>
        </SectionCard>
      </div>

      <aside className="grid gap-4 lg:sticky lg:top-24">
        <SectionCard title="Order summary" className="hidden lg:block">
          {summary}
        </SectionCard>
        <div className="bg-card grid gap-3 rounded-2xl border p-4 md:p-6">
          <Button type="submit" size="lg" className="w-full" disabled={!canSubmit}>
            {createOrder.isPending ? (
              <>
                <Loader2 className="animate-spin" aria-hidden /> Placing order…
              </>
            ) : (
              'Place order'
            )}
          </Button>
          <p className="text-muted-foreground flex items-center justify-center gap-1.5 text-xs">
            <Timer className="size-3.5" aria-hidden />
            You’ll have {formatDuration(paymentWindowSeconds)} to pay.
          </p>
          {quote.isError && (
            <p className="text-destructive-ink text-center text-xs">
              Live totals are unavailable — the order is still priced on the server.
            </p>
          )}
        </div>
      </aside>
    </form>
  );
};
