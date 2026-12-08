import { createLoader, type SearchParams } from 'nuqs/server';
import { currentCustomer } from '@/entities/customer/index.server';
import { CatalogView } from './catalog-view';
import { catalogFilterParsers } from '../model/filters';
import { normaliseSearch } from '../model/filters';
import { PAGE_SIZE } from '../model/filters';
import { listProducts, requestContext } from '@/shared/api/index.server';
import { PageHeader } from '@/shared/ui/page-header';
import { COUNTRY_META, vatLabel } from '@/entities/customer';

const loadFilters = createLoader(catalogFilterParsers);

export const CatalogPage = async ({
  searchParams,
}: {
  readonly searchParams: Promise<SearchParams>;
}) => {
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
