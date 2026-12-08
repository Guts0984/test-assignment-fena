import {
  customers,
  type Executor,
  orderEvents,
  orderItems,
  orders,
  products,
  type Tx,
} from '@fena/db';
import type { OrderState, PaymentStatus } from '@fena/domain';
import { Injectable } from '@nestjs/common';
import { and, asc, eq, inArray, lte, sql } from 'drizzle-orm';
import { DatabaseService } from '../infra/database.service.js';

export type OrderRow = typeof orders.$inferSelect;

const UNPAID: readonly PaymentStatus[] = ['awaiting_payment', 'failed'];

/** Worker-side order queries (intentionally separate from the API's repository). */
@Injectable()
export class OrdersRepository {
  constructor(private readonly database: DatabaseService) {}

  async findById(id: string, tx: Executor = this.database.db): Promise<OrderRow | null> {
    const [row] = await tx.select().from(orders).where(eq(orders.id, id)).limit(1);
    return row ?? null;
  }

  /** Unpaid orders past their deadline, oldest first — the sweeper's work list. */
  async findDueUnpaid(now: Date, limit: number): Promise<string[]> {
    const rows = await this.database.db
      .select({ id: orders.id })
      .from(orders)
      .where(and(inArray(orders.paymentStatus, [...UNPAID]), lte(orders.expiresAt, now)))
      .orderBy(asc(orders.expiresAt))
      .limit(limit);
    return rows.map((r) => r.id);
  }

  /**
   * Conditional UPDATE on the expected current state AND the deadline [R-EXP-3]:
   * if a payment committed first, 0 rows change and the caller does nothing.
   */
  async markExpired(
    tx: Tx,
    order: { readonly id: string; readonly from: OrderState; readonly to: OrderState },
    now: Date,
  ): Promise<boolean> {
    const rows = await tx
      .update(orders)
      .set({ ...order.to, expiredAt: now, updatedAt: now })
      .where(
        and(
          eq(orders.id, order.id),
          eq(orders.orderStatus, order.from.orderStatus),
          eq(orders.paymentStatus, order.from.paymentStatus),
          lte(orders.expiresAt, now),
        ),
      )
      .returning({ id: orders.id });
    return rows.length === 1;
  }

  /** Gives reserved stock back [R-STOCK-3]; rows touched in id order (no deadlocks). */
  async releaseStock(tx: Tx, orderId: string): Promise<void> {
    const items = await tx
      .select({ productId: orderItems.productId, quantity: orderItems.quantity })
      .from(orderItems)
      .where(eq(orderItems.orderId, orderId))
      .orderBy(asc(orderItems.productId));
    for (const item of items) {
      await tx
        .update(products)
        .set({ inStock: sql`${products.inStock} + ${item.quantity}`, updatedAt: sql`now()` })
        .where(eq(products.id, item.productId));
    }
  }

  async incrementAbandoned(tx: Tx, customerId: string): Promise<void> {
    await tx
      .update(customers)
      .set({ abandonedOrdersCount: sql`${customers.abandonedOrdersCount} + 1` })
      .where(eq(customers.id, customerId));
  }

  async addEvent(
    tx: Tx,
    event: { readonly orderId: string; readonly type: string; readonly at: Date },
  ): Promise<void> {
    await tx
      .insert(orderEvents)
      .values({ orderId: event.orderId, type: event.type, createdAt: event.at });
  }
}
