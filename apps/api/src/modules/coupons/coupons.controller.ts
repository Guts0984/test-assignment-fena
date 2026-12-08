import type { CouponListResponse } from '@fena/api-schema';
import { Controller, Get } from '@nestjs/common';
import { CurrentCustomer } from '../auth/auth.decorators.js';
import type { CustomerRow } from '../customers/customers.repository.js';
import { toCouponView } from './coupons.mapper.js';
import { CouponsService } from './coupons.service.js';

@Controller('me/coupons')
export class CouponsController {
  constructor(private readonly coupons: CouponsService) {}

  @Get()
  async listOwn(@CurrentCustomer() customer: CustomerRow): Promise<CouponListResponse> {
    const rows = await this.coupons.listOwn(customer.id);
    return { items: rows.map(toCouponView) };
  }
}
