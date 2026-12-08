import { discountCoupons, type Executor } from '@fena/db';
import { Injectable } from '@nestjs/common';
import { asc, eq } from 'drizzle-orm';
import { DatabaseService } from '../../infra/database/database.service.js';

export type CouponRow = typeof discountCoupons.$inferSelect;

@Injectable()
export class CouponsRepository {
  constructor(private readonly database: DatabaseService) {}

  async listByCustomer(customerId: string, tx: Executor = this.database.db): Promise<CouponRow[]> {
    return tx
      .select()
      .from(discountCoupons)
      .where(eq(discountCoupons.customerId, customerId))
      .orderBy(asc(discountCoupons.code));
  }
}
