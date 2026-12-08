'use client';

import type { OrderDetail } from '@fena/api-schema';
import { formatMoney } from '@fena/domain';
import { Loader2, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { isApiError } from '@/shared/api';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/shared/ui/alert-dialog';
import { Button } from '@/shared/ui/button';
import { useRequestRefund } from '../api/request-refund';

/** Full refund with a confirm dialog showing the amount [R-REF-1]. */
export const RefundCard = ({
  order,
  onUpdated,
}: {
  readonly order: OrderDetail;
  readonly onUpdated: (order: OrderDetail) => void;
}) => {
  const [open, setOpen] = useState(false);
  const refund = useRequestRefund(order.id, (updated) => {
    setOpen(false);
    onUpdated(updated);
    toast.success('Refund requested', { description: 'We’ll let you know when it completes.' });
  });
  const amount = formatMoney(order.totalMinor, order.currency);

  return (
    <section
      className="bg-card grid gap-3 rounded-2xl border p-4 md:p-6"
      aria-labelledby="refund-title"
    >
      <h2 id="refund-title" className="text-lg font-medium">
        Need to return it?
      </h2>
      <p className="text-muted-foreground text-sm">
        Request a full refund of {amount}. Items go back to stock; coupons aren’t restored.
      </p>
      {refund.isError && (
        <p role="alert" className="text-destructive-ink text-sm">
          {isApiError(refund.error) && refund.error.code === 'ORDER_NOT_REFUNDABLE'
            ? 'This order can no longer be refunded.'
            : 'The refund could not be requested. Please try again.'}
        </p>
      )}
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogTrigger asChild>
          <Button variant="outline">
            <RotateCcw aria-hidden /> Request full refund
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Refund {amount}?</AlertDialogTitle>
            <AlertDialogDescription>
              Order {order.number} will be refunded in full to the original payment method. This
              can’t be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={refund.isPending}>Keep order</AlertDialogCancel>
            <AlertDialogAction
              disabled={refund.isPending}
              onClick={(e) => {
                // Keep the dialog open until the request settles.
                e.preventDefault();
                refund.mutate(null);
              }}
            >
              {refund.isPending && <Loader2 className="animate-spin" aria-hidden />}
              Refund {amount}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
};
