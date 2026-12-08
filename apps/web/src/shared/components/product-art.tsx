import type { ProductCategory } from '@fena/domain';
import {
  Armchair,
  BedDouble,
  Camera,
  Gift,
  Headphones,
  Lamp,
  Laptop,
  Leaf,
  type LucideIcon,
  Monitor,
  Package,
  Sofa,
  Speaker,
} from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { type ArtKind, artKindOf, artVariant } from '@/shared/lib/product-art';

const ART: Readonly<
  Record<ArtKind, { readonly gradient: string; readonly icons: readonly LucideIcon[] }>
> = {
  furniture: {
    gradient:
      'from-amber-100 to-orange-300 text-orange-900/70 dark:from-amber-900/50 dark:to-orange-800/60 dark:text-orange-100/80',
    icons: [Sofa, Armchair, Lamp, BedDouble],
  },
  electronics: {
    gradient:
      'from-slate-200 to-sky-300 text-sky-950/70 dark:from-slate-800 dark:to-sky-900/70 dark:text-sky-100/80',
    icons: [Headphones, Laptop, Monitor, Speaker, Camera],
  },
  other: {
    gradient:
      'from-lime-100 to-emerald-300 text-emerald-950/70 dark:from-emerald-950 dark:to-emerald-800/70 dark:text-emerald-100/80',
    icons: [Gift, Leaf, Package],
  },
};

/** Products have no images: a deterministic gradient tile + category icon per product. */
export const ProductArt = ({
  productId,
  category,
  className,
  iconClassName,
}: {
  readonly productId: string;
  readonly category: ProductCategory;
  readonly className?: string;
  readonly iconClassName?: string;
}) => {
  const art = ART[artKindOf(category)];
  const Icon = art.icons[artVariant(productId, art.icons.length)] ?? Package;
  return (
    <div
      aria-hidden
      className={cn('grid place-items-center bg-gradient-to-br', art.gradient, className)}
    >
      <Icon className={cn('size-12 stroke-[1.25]', iconClassName)} />
    </div>
  );
};
