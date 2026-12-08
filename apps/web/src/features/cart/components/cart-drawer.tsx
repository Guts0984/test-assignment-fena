'use client';

import { formatMoney, formatVatRate } from '@fena/domain';
import { ShoppingBag } from 'lucide-react';
import Link from 'next/link';
import { toast } from 'sonner';
import { useMediaQuery } from '@/shared/hooks/use-media-query';
import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';
import { ScrollArea } from '@/shared/ui/scroll-area';
import { Separator } from '@/shared/ui/separator';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/shared/ui/sheet';
import { useQuote } from '../api/quote';
import { useCart } from '../hooks/use-cart';
import { cartItems, stockNotice } from '../model/cart-reducer';
import { CartLine } from './cart-line';

const Row = ({
  label,
  value,
  strong = false,
}: {
  readonly label: string;
  readonly value: string;
  readonly strong?: boolean;
}) => (
  <div className={cn('flex justify-between gap-4', strong ? 'text-base font-semibold' : 'text-sm')}>
    <span className={strong ? undefined : 'text-muted-foreground'}>{label}</span>
    <span className="font-mono tabular-nums">{value}</span>
  </div>
);

/** Right sheet on desktop, bottom sheet on mobile; live server quote in the footer. */
export const CartDrawer = () => {
  const cart = useCart();
  const isDesktop = useMediaQuery('(min-width: 768px)');
  const items = cartItems(cart.state);
  const quote = useQuote({ items: [...items] }, { enabled: cart.isOpen });
  const q = items.length > 0 ? quote.data : undefined;
  const noticeFor = (productId: string): string | undefined => {
    const w = q?.warnings.find((x) => x.productId === productId);
    return w === undefined ? undefined : stockNotice(w.available);
  };

  const removeLine = (productId: string) => {
    const index = cart.state.lines.findIndex((l) => l.productId === productId);
    const line = cart.remove(productId);
    if (line === undefined) return;
    toast(`Removed ${line.name}`, {
      action: {
        label: 'Undo',
        onClick: () => {
          cart.restore(line, index);
        },
      },
    });
  };

  return (
    <Sheet open={cart.isOpen} onOpenChange={cart.setOpen}>
      <SheetContent
        side={isDesktop ? 'right' : 'bottom'}
        // The "Undo" toast lives outside the sheet: clicking it must not close the cart.
        onInteractOutside={(event) => {
          if (event.target instanceof Element && event.target.closest('[data-sonner-toaster]')) {
            event.preventDefault();
          }
        }}
        className={cn(
          'flex flex-col gap-0 p-0',
          isDesktop ? 'w-full sm:max-w-[420px]' : 'max-h-[85dvh] rounded-t-2xl',
        )}
      >
        <SheetHeader className="border-b px-5 py-4">
          <SheetTitle>Your cart</SheetTitle>
          <SheetDescription>
            {cart.count === 0
              ? 'Nothing here yet.'
              : `${String(cart.count)} ${cart.count === 1 ? 'item' : 'items'}`}
          </SheetDescription>
        </SheetHeader>

        {cart.state.lines.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 py-16 text-center">
            <div className="bg-muted grid size-16 place-items-center rounded-full">
              <ShoppingBag className="text-muted-foreground size-7" aria-hidden />
            </div>
            <div>
              <p className="font-medium">Your cart is empty</p>
              <p className="text-muted-foreground text-sm">Find something you love in the shop.</p>
            </div>
            <Button
              variant="outline"
              onClick={() => {
                cart.setOpen(false);
              }}
              asChild
            >
              <Link href="/">Browse products</Link>
            </Button>
          </div>
        ) : (
          <>
            <ScrollArea className="min-h-0 flex-1 px-5">
              <ul className="divide-y">
                {cart.state.lines.map((line) => (
                  <CartLine
                    key={line.productId}
                    line={line}
                    notice={noticeFor(line.productId)}
                    onQuantity={(n) => {
                      cart.setQuantity(line.productId, n);
                    }}
                    onRemove={() => {
                      removeLine(line.productId);
                    }}
                  />
                ))}
              </ul>
            </ScrollArea>
            <SheetFooter className="bg-muted/30 gap-3 border-t px-5 py-4">
              <div
                aria-live="polite"
                className={cn('grid gap-1.5 transition-opacity', quote.isFetching && 'opacity-60')}
              >
                <Row
                  label="Subtotal (ex. VAT)"
                  value={formatMoney(q?.subtotalMinor ?? cart.subtotalMinor, cart.currency)}
                />
                {q !== undefined && (
                  <>
                    <Row
                      label={`VAT (${formatVatRate(q.vatRateBp)})`}
                      value={formatMoney(q.vatMinor, q.currency)}
                    />
                    <Separator className="my-1" />
                    <Row
                      label="Estimated total"
                      value={formatMoney(q.totalMinor, q.currency)}
                      strong
                    />
                  </>
                )}
                <p className="text-muted-foreground text-xs">
                  Coupons are applied at checkout.
                  {quote.isError && ' Live totals are unavailable right now.'}
                </p>
              </div>
              <Button
                asChild
                size="lg"
                className="w-full"
                onClick={() => {
                  cart.setOpen(false);
                }}
              >
                <Link href="/checkout">Checkout</Link>
              </Button>
            </SheetFooter>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
};
