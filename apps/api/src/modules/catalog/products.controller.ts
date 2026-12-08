import {
  type ListProductsQuery,
  listProductsQuerySchema,
  type ProductListResponse,
  productIdSchema,
  type ProductView,
} from '@fena/api-schema';
import type { Market } from '@fena/domain';
import { Controller, Get, Param, Query } from '@nestjs/common';
import { CurrentCustomer } from '../auth/auth.decorators.js';
import type { CustomerRow } from '../customers/customers.repository.js';
import { toProductView } from './products.mapper.js';
import { ProductsService } from './products.service.js';

const marketOf = (customer: CustomerRow): Market => ({
  currency: customer.orderCurrency,
  deliveryCountry: customer.deliveryCountry,
});

@Controller('products')
export class ProductsController {
  constructor(private readonly products: ProductsService) {}

  @Get()
  async list(
    @Query({ schema: listProductsQuerySchema }) query: ListProductsQuery,
    @CurrentCustomer() customer: CustomerRow,
  ): Promise<ProductListResponse> {
    const page = await this.products.list(query);
    const market = marketOf(customer);
    return {
      items: page.items.map((row) => toProductView(row, market)),
      nextCursor: page.nextCursor,
    };
  }

  @Get(':id')
  async get(
    @Param('id', { schema: productIdSchema }) id: string,
    @CurrentCustomer() customer: CustomerRow,
  ): Promise<ProductView> {
    return toProductView(await this.products.get(id), marketOf(customer));
  }
}
