import type { CustomerView } from '@fena/api-schema';
import type { CustomerRow } from './customers.repository.js';

/** Public view of a customer — never includes the password hash. */
export const toCustomerView = (row: CustomerRow): CustomerView => ({
  id: row.id,
  name: row.name,
  email: row.email,
  deliveryCountry: row.deliveryCountry,
  orderCurrency: row.orderCurrency,
  completedOrdersCount: row.completedOrdersCount,
  abandonedOrdersCount: row.abandonedOrdersCount,
});
