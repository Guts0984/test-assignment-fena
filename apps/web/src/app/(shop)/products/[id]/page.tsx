import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AddToCart, AvailabilityBadge, PriceTag } from '@/features/catalog';
import { getProduct } from '@/features/catalog/server';
import { requestContext } from '@/shared/bff/request-context';
import { ProductArt } from '@/shared/components/product-art';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/shared/ui/breadcrumb';

const ProductPage = async ({ params }: PageProps<'/products/[id]'>) => {
  const { id } = await params;
  const result = await getProduct(await requestContext(), id);
  if (!result.ok) {
    if (result.error.status === 404) notFound();
    throw new Error(result.error.body.error.message);
  }
  const product = result.value;

  return (
    <div className="grid gap-6">
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink asChild>
              <Link href="/">Shop</Link>
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage className="line-clamp-1">{product.name}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <div className="grid gap-6 md:grid-cols-2 md:gap-10">
        <ProductArt
          productId={product.id}
          category={product.category}
          className="aspect-square rounded-2xl border"
          iconClassName="size-28 md:size-36"
        />
        <div className="flex flex-col gap-5">
          <div className="grid gap-2">
            <AvailabilityBadge product={product} />
            <h1 className="text-2xl/8 font-semibold tracking-tight md:text-3xl">{product.name}</h1>
            <p className="text-muted-foreground">{product.shortDescription}</p>
          </div>
          <div className="bg-card grid gap-5 rounded-2xl border p-4 md:p-6">
            <PriceTag product={product} size="lg" />
            <AddToCart product={product} size="lg" />
            <p className="text-muted-foreground text-xs">
              VAT is charged at your delivery country’s rate. Coupons are applied at checkout.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ProductPage;
