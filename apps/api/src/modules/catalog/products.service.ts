import type { ListProductsQuery } from '@fena/contracts';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { DomainException } from '../../common/exceptions/domain.exception.js';
import { decodeCursor, paginate } from '../../common/pagination/cursor.js';
import { type ProductRow, ProductsRepository } from './products.repository.js';

const productCursorSchema = z.object({ name: z.string(), id: z.string() });

@Injectable()
export class ProductsService {
  constructor(private readonly products: ProductsRepository) {}

  async list(
    query: ListProductsQuery,
  ): Promise<{ items: ProductRow[]; nextCursor: string | null }> {
    const rows = await this.products.list({
      search: query.search,
      category: query.category,
      after:
        query.cursor === undefined ? undefined : decodeCursor(query.cursor, productCursorSchema),
      limit: query.limit + 1,
    });
    return paginate(rows, query.limit, (row) => ({ name: row.name, id: row.id }));
  }

  async get(id: string): Promise<ProductRow> {
    const row = await this.products.findById(id);
    if (row === null) throw new DomainException('PRODUCT_NOT_FOUND', { productId: id });
    return row;
  }
}
