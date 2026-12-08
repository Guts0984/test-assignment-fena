import { Injectable } from '@nestjs/common';
import { type CouponRow, CouponsRepository } from './coupons.repository.js';

@Injectable()
export class CouponsService {
  constructor(private readonly coupons: CouponsRepository) {}

  /** Only the signed-in customer's own coupons [R-CPN-2, R-CPN-7]. */
  listOwn(customerId: string): Promise<CouponRow[]> {
    return this.coupons.listByCustomer(customerId);
  }
}
