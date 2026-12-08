import {
  emailNotifications,
  type Executor,
  orderEvents,
  orderItems,
  orders,
  paymentAttempts,
  type Tx,
} from '@fena/db';
import type { PaymentStatus } from '@fena/domain';
import { Injectable } from '@nestjs/common';
import { and, asc, desc, eq, inArray, lt, sql, type SQL } from 'drizzle-orm';
import { DatabaseService } from '../../infra/database/database.service.js';

export type OrderRow = typeof orders.$inferSelect;
export type NewOrderRow = typeof orders.$inferInsert;
export type OrderItemRow = typeof orderItems.$inferSelect;
export type NewOrderItemRow = Omit<typeof orderItems.$inferInsert, 'orderId'>;
export type PaymentAttemptRow = typeof paymentAttempts.$inferSelect;
export type EmailNotificationRow = typeof emailNotifications.$inferSelect;
export type OrderEventRow = typeof orderEvents.$inferSelect;
export type OrderSummaryRow = OrderRow & { readonly itemCount: number };

/** Everything the order detail view needs, loaded by one service call. */
export type OrderBundle = {
  readonly order: OrderRow;
  readonly items: readonly OrderItemRow[];
  readonly attempts: readonly PaymentAttemptRow[];
  readonly email: EmailNotificationRow | null;
  readonly events: readonly OrderEventRow[];
};

// Columns are written table-qualified on purpose: Drizzle renders `${orders.id}` as a
// bare "id" inside this subquery, which then resolves to order_items.id (count was 0).
const itemCount = sql<number>`(
  select coalesce(sum("oi"."quantity"), 0)::int from ${orderItems} as "oi"
  where "oi"."order_id" = "orders"."id"
)`;

@Injectable()
export class OrdersRepository {
  constructor(private readonly database: DatabaseService) {}

  async insert(tx: Tx, order: NewOrderRow, items: readonly NewOrderItemRow[]): Promise<OrderRow> {
    const [row] = await tx.insert(orders).values(order).returning();
    if (row === undefined) throw new Error('order insert returned no row');
    await tx.insert(orderItems).values(items.map((item) => ({ ...item, orderId: row.id })));
    return row;
  }

  /** Append-only timeline entry; `at` from ClockService keeps tests deterministic. */
  async addEvent(
    tx: Tx,
    event: {
      readonly orderId: string;
      readonly type: string;
      readonly data?: Readonly<Record<string, unknown>>;
      readonly at: Date;
    },
  ): Promise<void> {
    await tx.insert(orderEvents).values({
      orderId: event.orderId,
      type: event.type,
      data: event.data ?? {},
      createdAt: event.at,
    });
  }

  /** Own orders only: another customer's id is indistinguishable from a missing one. */
  async findOwned(
    id: string,
    customerId: string,
    tx: Executor = this.database.db,
  ): Promise<OrderRow | null> {
    const [row] = await tx
      .select()
      .from(orders)
      .where(and(eq(orders.id, id), eq(orders.customerId, customerId)))
      .limit(1);
    return row ?? null;
  }

  /** Newest first; keyset on the UUIDv7 id (time-ordered). */
  async listOwned(filter: {
    readonly customerId: string;
    readonly paymentStatuses?: readonly PaymentStatus[] | undefined;
    readonly beforeId?: string | undefined;
    readonly limit: number;
  }): Promise<OrderSummaryRow[]> {
    const conditions: SQL[] = [eq(orders.customerId, filter.customerId)];
    if (filter.paymentStatuses !== undefined) {
      conditions.push(inArray(orders.paymentStatus, [...filter.paymentStatuses]));
    }
    if (filter.beforeId !== undefined) conditions.push(lt(orders.id, filter.beforeId));
    const rows = await this.database.db
      .select({ order: orders, itemCount })
      .from(orders)
      .where(and(...conditions))
      .orderBy(desc(orders.id))
      .limit(filter.limit);
    return rows.map((r) => ({ ...r.order, itemCount: r.itemCount }));
  }

  async loadBundle(order: OrderRow, tx: Executor = this.database.db): Promise<OrderBundle> {
    const [items, attempts, emails, events] = await Promise.all([
      tx
        .select()
        .from(orderItems)
        .where(eq(orderItems.orderId, order.id))
        .orderBy(asc(orderItems.id)),
      tx
        .select()
        .from(paymentAttempts)
        .where(eq(paymentAttempts.orderId, order.id))
        .orderBy(asc(paymentAttempts.id)),
      tx
        .select()
        .from(emailNotifications)
        .where(
          and(
            eq(emailNotifications.orderId, order.id),
            eq(emailNotifications.type, 'order_confirmed'),
          ),
        )
        .limit(1),
      tx
        .select()
        .from(orderEvents)
        .where(eq(orderEvents.orderId, order.id))
        .orderBy(asc(orderEvents.createdAt), asc(orderEvents.id)),
    ]);
    return { order, items, attempts, email: emails[0] ?? null, events };
  }
}
