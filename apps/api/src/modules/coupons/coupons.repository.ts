import { discountCoupons, type Executor } from '@fena/db';
import { Injectable } from '@nestjs/common';
import { and, asc, eq } from 'drizzle-orm';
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

  /** Codes are stored upper-case; a code owned by someone else is simply not found [R-CPN-2]. */
  async findOwnByCode(
    customerId: string,
    code: string,
    tx: Executor = this.database.db,
  ): Promise<CouponRow | null> {
    const [row] = await tx
      .select()
      .from(discountCoupons)
      .where(and(eq(discountCoupons.customerId, customerId), eq(discountCoupons.code, code)))
      .limit(1);
    return row ?? null;
  }
}
