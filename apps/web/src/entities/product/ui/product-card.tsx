import type { ProductView } from '@fena/api-schema';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { ProductArt } from '@/shared/ui/product-art';
import { AvailabilityBadge } from './availability-badge';
import { PriceTag } from './price-tag';

const CATEGORY_LABEL = { furniture: 'Furniture', electronics: 'Electronics' } as const;

/** Product tile; `action` is the buy control (the add-to-cart feature), passed in by the page. */
export const ProductCard = ({
  product,
  action,
}: {
  readonly product: ProductView;
  readonly action: ReactNode;
}) => (
  <article className="group bg-card relative flex flex-col overflow-hidden rounded-2xl border transition hover:-translate-y-0.5 hover:shadow-sm motion-reduce:transition-none motion-reduce:hover:translate-y-0">
    <Link
      href={`/products/${encodeURIComponent(product.id)}`}
      className="focus-visible:ring-primary/50 rounded-t-2xl outline-none focus-visible:ring-2"
    >
      <ProductArt productId={product.id} category={product.category} className="aspect-[4/3]" />
      <span className="sr-only">View {product.name}</span>
    </Link>
    <div className="flex flex-1 flex-col gap-3 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
          {product.category === null ? 'Other' : CATEGORY_LABEL[product.category]}
        </span>
        <AvailabilityBadge product={product} />
      </div>
      <div>
        <h3 className="line-clamp-1 font-medium">
          <Link href={`/products/${encodeURIComponent(product.id)}`} className="hover:underline">
            {product.name}
          </Link>
        </h3>
        <p className="text-muted-foreground mt-1 line-clamp-2 text-sm">
          {product.shortDescription}
        </p>
      </div>
      <div className="mt-auto grid gap-3">
        <PriceTag product={product} />
        {action}
      </div>
    </div>
  </article>
);
