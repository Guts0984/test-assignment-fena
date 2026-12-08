import type { ProductView } from '@fena/contracts';
import { AlertTriangle, Ban, CheckCircle2, Clock, Globe } from 'lucide-react';
import type { ReactNode } from 'react';
import { type BadgeTone, ToneBadge } from '@/shared/components/tone-badge';
import { availabilityMeta } from '../model/availability';

const ICON: Readonly<Record<BadgeTone, ReactNode>> = {
  success: <CheckCircle2 aria-hidden />,
  warning: <AlertTriangle aria-hidden />,
  info: <Clock aria-hidden />,
  destructive: <Ban aria-hidden />,
  muted: <Globe aria-hidden />,
};

export const AvailabilityBadge = ({ product }: { readonly product: ProductView }) => {
  const meta = availabilityMeta(
    product.stock.availability,
    product.stock.remaining,
    product.currency,
  );
  return (
    <ToneBadge tone={meta.tone} icon={ICON[meta.tone]}>
      {meta.label}
    </ToneBadge>
  );
};
