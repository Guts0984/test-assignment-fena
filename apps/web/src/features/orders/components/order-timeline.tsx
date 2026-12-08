import type { OrderDetail } from '@fena/contracts';
import { formatDistanceStrict } from 'date-fns';
import {
  CheckCircle2,
  CircleDot,
  CreditCard,
  Mail,
  MailX,
  PackageCheck,
  RotateCcw,
  ShoppingBag,
  TimerOff,
  XCircle,
} from 'lucide-react';
import type { ReactNode } from 'react';
import type { BadgeTone } from '@/shared/components/tone-badge';
import { cn } from '@/shared/lib/cn';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/ui/tooltip';
import { type TimelineIcon, timelineOf } from '../model/timeline';

const ICON: Readonly<Record<TimelineIcon, ReactNode>> = {
  created: <ShoppingBag aria-hidden />,
  'payment-failed': <XCircle aria-hidden />,
  'payment-succeeded': <CreditCard aria-hidden />,
  confirmed: <PackageCheck aria-hidden />,
  expired: <TimerOff aria-hidden />,
  email: <Mail aria-hidden />,
  'email-failed': <MailX aria-hidden />,
  refund: <RotateCcw aria-hidden />,
  'refund-done': <CheckCircle2 aria-hidden />,
  'refund-failed': <XCircle aria-hidden />,
  event: <CircleDot aria-hidden />,
};

const DOT: Readonly<Record<BadgeTone, string>> = {
  success: 'bg-success/12 text-success',
  warning: 'bg-warning/20 text-amber-700 dark:text-warning',
  info: 'bg-info/12 text-info',
  destructive: 'bg-destructive/10 text-destructive',
  muted: 'bg-muted text-muted-foreground',
};

const absolute = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'medium' });

export const OrderTimeline = ({
  order,
}: {
  readonly order: Pick<OrderDetail, 'timeline' | 'currency' | 'serverTime'>;
}) => {
  const entries = timelineOf(order);
  const now = new Date(order.serverTime);
  return (
    <ol className="relative grid gap-5">
      {entries.map((e, i) => (
        <li key={e.id} className="relative flex gap-3">
          {i < entries.length - 1 && (
            <span aria-hidden className="bg-border absolute top-9 bottom-[-1.25rem] left-4 w-px" />
          )}
          <span
            className={cn(
              'grid size-8 shrink-0 place-items-center rounded-full [&>svg]:size-4',
              DOT[e.tone],
            )}
          >
            {ICON[e.icon]}
          </span>
          <div className="min-w-0 pt-1">
            <p className="text-sm font-medium">{e.title}</p>
            {e.description !== null && (
              <p className="text-muted-foreground text-sm">{e.description}</p>
            )}
            <Tooltip>
              <TooltipTrigger asChild>
                <time dateTime={e.at} className="text-muted-foreground text-xs" tabIndex={0}>
                  {formatDistanceStrict(new Date(e.at), now, { addSuffix: true })}
                </time>
              </TooltipTrigger>
              <TooltipContent>{absolute.format(new Date(e.at))}</TooltipContent>
            </Tooltip>
          </div>
        </li>
      ))}
    </ol>
  );
};
