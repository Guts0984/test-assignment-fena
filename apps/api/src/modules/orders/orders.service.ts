import type {
  CreateOrderRequest,
  ListOrdersQuery,
  OrderListFilter,
  QuoteRequest,
} from '@fena/contracts';
import { orderIdSchema } from '@fena/contracts';
import type { Tx } from '@fena/db';
import {
  checkCheckoutEmail,
  customerId as toCustomerId,
  expiresAtFor,
  INITIAL_STATE,
  mergeItems,
  normaliseCouponCode,
  type OrderItemInput,
  type PaymentStatus,
  type PriceOrderInput,
  priceOrder,
  productId as toProductId,
  type Quote,
  quoteOrder,
  type StockShortfall,
  stockShortfalls,
} from '@fena/domain';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { z } from 'zod';
import { DomainException } from '../../common/exceptions/domain.exception.js';
import { decodeCursor, paginate } from '../../common/pagination/cursor.js';
import { ClockService } from '../../common/services/clock.service.js';
import type { Env } from '../../config/env.schema.js';
import { DatabaseService } from '../../infra/database/database.service.js';
import { IdempotencyService } from '../../infra/idempotency/idempotency.service.js';
import { OutboxService } from '../../infra/outbox/outbox.service.js';
import { toDomainProduct } from '../catalog/products.mapper.js';
import { ProductsRepository } from '../catalog/products.repository.js';
import { toDomainCoupon } from '../coupons/coupons.mapper.js';
import { CouponsRepository } from '../coupons/coupons.repository.js';
import type { CustomerRow } from '../customers/customers.repository.js';
import { CustomersRepository } from '../customers/customers.repository.js';
import { type OrderBundle, OrdersRepository, type OrderSummaryRow } from './orders.repository.js';

const FILTER_STATUSES: Readonly<Record<OrderListFilter, readonly PaymentStatus[]>> = {
  awaiting_payment: ['awaiting_payment', 'failed'],
  paid: ['paid'],
  refunds: ['refund_pending', 'refunded'],
  expired: ['expired'],
};

const orderCursorSchema = z.object({ id: z.uuid() });
const replayBodySchema = z.object({ orderId: z.uuid() });

const toItems = (items: QuoteRequest['items']): readonly OrderItemInput[] =>
  items.map((i) => ({ productId: toProductId(i.productId), quantity: i.quantity }));

const insufficientStock = (shortfalls: readonly StockShortfall[]): DomainException =>
  new DomainException('INSUFFICIENT_STOCK', { items: shortfalls });

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);
  private readonly paymentTtlSeconds: number;

  constructor(
    private readonly database: DatabaseService,
    private readonly orders: OrdersRepository,
    private readonly products: ProductsRepository,
    private readonly coupons: CouponsRepository,
    private readonly customers: CustomersRepository,
    private readonly idempotency: IdempotencyService,
    private readonly outbox: OutboxService,
    private readonly clock: ClockService,
    config: ConfigService<Env, true>,
  ) {
    this.paymentTtlSeconds = config.get('PAYMENT_TTL_SECONDS', { infer: true });
  }

  private async pricingInput(
    customer: CustomerRow,
    request: QuoteRequest,
    tx?: Tx,
    locked?: Awaited<ReturnType<ProductsRepository['lockByIds']>>,
  ): Promise<PriceOrderInput> {
    const items = toItems(request.items);
    const productRows =
      locked ?? (await this.products.findByIds([...new Set(items.map((i) => i.productId))], tx));
    const code = request.couponCode === undefined ? '' : normaliseCouponCode(request.couponCode);
    const couponRow = code === '' ? null : await this.coupons.findOwnByCode(customer.id, code, tx);
    return {
      customer: {
        id: toCustomerId(customer.id),
        deliveryCountry: customer.deliveryCountry,
        orderCurrency: customer.orderCurrency,
      },
      products: productRows.map(toDomainProduct),
      items,
      couponCode: request.couponCode,
      coupon: couponRow === null ? null : toDomainCoupon(couponRow),
    };
  }

  /** Checkout preview: no side effects; same pricing function as creation. */
  async quote(
    customer: CustomerRow,
    request: QuoteRequest,
  ): Promise<{ quote: Quote; shortfalls: readonly StockShortfall[] }> {
    const input = await this.pricingInput(customer, request);
    const result = quoteOrder(input);
    if (!result.ok) throw DomainException.from(result.error);
    return {
      quote: result.value,
      shortfalls: stockShortfalls(input.products, mergeItems(input.items)),
    };
  }

  /**
   * Creates an order atomically [R-ORD-*, R-STOCK-2, R-CPN-2]: claim the idempotency key,
   * lock products in id order, price with the domain, reserve stock with conditional
   * updates, insert order + items + timeline + outbox — all or nothing. Returns the id.
   */
  async create(customer: CustomerRow, request: CreateOrderRequest, key: string): Promise<string> {
    const ref = { customerId: customer.id, scope: 'orders.create', key } as const;
    const requestHash = this.idempotency.hash(request);

    const existing = await this.idempotency.find(ref);
    if (existing !== null) return this.replay(existing, requestHash);

    const owner = await this.customers.findByEmail(request.email);
    const email = checkCheckoutEmail({
      entered: request.email,
      accountEmail: customer.email,
      enteredBelongsToACustomer: owner !== null,
    });
    if (!email.ok) throw DomainException.from(email.error);

    try {
      return await this.database.transaction(async (tx) => {
        await this.idempotency.claim(tx, ref, requestHash);
        const merged = mergeItems(toItems(request.items));
        const locked = await this.products.lockByIds(
          [...new Set(merged.map((i) => i.productId))].sort(),
          tx,
        );
        const input = await this.pricingInput(customer, request, tx, locked);
        const priced = priceOrder(input);
        if (!priced.ok) throw DomainException.from(priced.error);

        const shortfalls = stockShortfalls(input.products, merged);
        if (shortfalls.length > 0) throw insufficientStock(shortfalls);
        for (const line of priced.value.lines) {
          // Rows are locked, so this cannot fail unless the domain check above is wrong.
          if (!(await this.products.reserve(line.productId, line.quantity, tx))) {
            throw insufficientStock(stockShortfalls(input.products, [line]));
          }
        }

        const now = this.clock.now();
        const order = priced.value;
        const row = await this.orders.insert(
          tx,
          {
            customerId: customer.id,
            email: customer.email,
            deliveryCountry: order.deliveryCountry,
            currency: order.currency,
            vatRateBp: order.vatRateBp,
            couponId: order.coupon?.id ?? null,
            couponCode: order.coupon?.code ?? null,
            couponPercentage: order.coupon?.discountPercentage ?? null,
            couponCategory: order.coupon?.category ?? null,
            subtotalMinor: order.subtotalMinor,
            discountMinor: order.discountMinor,
            vatMinor: order.vatMinor,
            totalMinor: order.totalMinor,
            ...INITIAL_STATE,
            expiresAt: expiresAtFor(now, this.paymentTtlSeconds),
            createdAt: now,
            updatedAt: now,
          },
          order.lines.map((l) => ({
            productId: l.productId,
            productName: l.name,
            productCategory: l.category,
            unitPriceMinor: l.unitPriceMinor,
            quantity: l.quantity,
            netMinor: l.netMinor,
            discountMinor: l.discountMinor,
            vatMinor: l.vatMinor,
            totalMinor: l.totalMinor,
          })),
        );
        await this.orders.addEvent(tx, {
          orderId: row.id,
          type: 'created',
          data: { totalMinor: row.totalMinor, currency: row.currency, couponCode: row.couponCode },
          at: now,
        });
        await this.outbox.write(tx, {
          type: 'order.created',
          aggregateId: row.id,
          payload: {
            orderId: row.id,
            customerId: customer.id,
            expiresAt: row.expiresAt.toISOString(),
          },
        });
        await this.idempotency.complete(tx, ref, 201, { orderId: row.id });
        this.logger.log({ orderId: row.id, customerId: customer.id }, 'order created');
        return row.id;
      });
    } catch (error) {
      // A concurrent request with the same key committed first: replay its result.
      if (this.idempotency.isKeyConflict(error)) {
        const winner = await this.idempotency.find(ref);
        if (winner !== null) return this.replay(winner, requestHash);
      }
      throw error;
    }
  }

  private replay(
    record: { requestHash: string; responseBody: unknown },
    requestHash: string,
  ): string {
    if (record.requestHash !== requestHash) throw new DomainException('IDEMPOTENCY_KEY_REUSED');
    return replayBodySchema.parse(record.responseBody).orderId;
  }

  async list(
    customer: CustomerRow,
    query: ListOrdersQuery,
  ): Promise<{ items: OrderSummaryRow[]; nextCursor: string | null }> {
    const rows = await this.orders.listOwned({
      customerId: customer.id,
      paymentStatuses: query.status === undefined ? undefined : FILTER_STATUSES[query.status],
      beforeId:
        query.cursor === undefined ? undefined : decodeCursor(query.cursor, orderCursorSchema).id,
      limit: query.limit + 1,
    });
    return paginate(rows, query.limit, (row) => ({ id: row.id }));
  }

  /** 404 for missing, malformed and other customers' ids alike — no existence leak. */
  async detail(customer: CustomerRow, id: string): Promise<OrderBundle> {
    const parsed = orderIdSchema.safeParse(id);
    const order = parsed.success ? await this.orders.findOwned(parsed.data, customer.id) : null;
    if (order === null) throw new DomainException('ORDER_NOT_FOUND');
    return this.orders.loadBundle(order);
  }

  now(): Date {
    return this.clock.now();
  }
}
