import { createLoader, type SearchParams } from 'nuqs/server';
import { currentCustomer } from '@/features/auth/server';
import { CatalogView, catalogFilterParsers, normaliseSearch, PAGE_SIZE } from '@/features/catalog';
import { listProducts } from '@/features/catalog/server';
import { requestContext } from '@/shared/bff/request-context';
import { PageHeader } from '@/shared/components/page-header';
import { COUNTRY_META, vatLabel } from '@/shared/lib/market';

const loadFilters = createLoader(catalogFilterParsers);

const ShopPage = async ({ searchParams }: { readonly searchParams: Promise<SearchParams> }) => {
  const [customer, { q, category }] = await Promise.all([
    currentCustomer(),
    loadFilters(searchParams),
  ]);
  const filters = { search: normaliseSearch(q), category: category ?? undefined };
  const page = await listProducts(await requestContext(), {
    limit: PAGE_SIZE,
    ...(filters.search === undefined ? {} : { search: filters.search }),
    ...(filters.category === undefined ? {} : { category: filters.category }),
  });
  if (!page.ok) throw new Error(page.error.body.error.message);
  const country = COUNTRY_META[customer.deliveryCountry];

  return (
    <section className="grid gap-6 md:gap-8">
      <PageHeader
        title="Shop"
        description={`Prices shown in ${customer.orderCurrency} excl. VAT · Delivery to ${country.flag} ${country.name} (VAT ${vatLabel(customer.deliveryCountry)})`}
      />
      <CatalogView initial={{ filters, page: page.value }} />
    </section>
  );
};

export default ShopPage;
