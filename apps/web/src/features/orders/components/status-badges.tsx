import type { OrderStatus, PaymentStatus } from '@fena/domain';
import { CheckCircle2, Circle, Clock, Loader2, RotateCcw, TimerOff, XCircle } from 'lucide-react';
import type { ReactNode } from 'react';
import { ToneBadge } from '@/shared/components/tone-badge';
import { cn } from '@/shared/lib/cn';
import {
  ORDER_STATUS_META,
  PAYMENT_STATUS_META,
  type StatusIcon,
  type StatusMeta,
} from '../model/status-meta';

const ICONS: Readonly<Record<StatusIcon, ReactNode>> = {
  clock: <Clock aria-hidden />,
  x: <XCircle aria-hidden />,
  check: <CheckCircle2 aria-hidden />,
  'timer-off': <TimerOff aria-hidden />,
  spinner: <Loader2 className="animate-spin motion-reduce:animate-none" aria-hidden />,
  rotate: <RotateCcw aria-hidden />,
  circle: <Circle aria-hidden />,
};

const Badge = ({ meta, outline }: { readonly meta: StatusMeta; readonly outline: boolean }) => (
  <ToneBadge tone={meta.tone} icon={ICONS[meta.icon]} className={cn(outline && 'bg-transparent')}>
    {meta.label}
  </ToneBadge>
);

/** Payment status filled, order status outlined — always shown side by side. */
export const StatusBadges = ({
  orderStatus,
  paymentStatus,
}: {
  readonly orderStatus: OrderStatus;
  readonly paymentStatus: PaymentStatus;
}) => (
  <span className="flex flex-wrap items-center gap-1.5">
    <Badge meta={PAYMENT_STATUS_META[paymentStatus]} outline={false} />
    <Badge meta={ORDER_STATUS_META[orderStatus]} outline />
  </span>
);
