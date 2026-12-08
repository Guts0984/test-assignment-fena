import { emailNotifications, type Executor, orderItems, orders, type Tx } from '@fena/db';
import { Injectable } from '@nestjs/common';
import { and, asc, eq, ne, sql } from 'drizzle-orm';
import { DatabaseService } from '../infra/database.service.js';
import type { OrderRow } from './orders.repository.js';

@Injectable()
export class EmailNotificationsRepository {
  constructor(private readonly database: DatabaseService) {}

  async findWithOrder(id: string, tx: Executor = this.database.db) {
    const [row] = await tx
      .select({ notification: emailNotifications, order: orders })
      .from(emailNotifications)
      .innerJoin(orders, eq(orders.id, emailNotifications.orderId))
      .where(eq(emailNotifications.id, id))
      .limit(1);
    if (row === undefined) return null;
    const items = await tx
      .select()
      .from(orderItems)
      .where(eq(orderItems.orderId, row.order.id))
      .orderBy(asc(orderItems.id));
    return { ...row, items };
  }

  /** Starts an attempt unless already sent; returns false if there is nothing to do. */
  async markSending(id: string, now: Date): Promise<boolean> {
    const rows = await this.database.db
      .update(emailNotifications)
      .set({ status: 'sending', attempts: sql`${emailNotifications.attempts} + 1`, updatedAt: now })
      .where(and(eq(emailNotifications.id, id), ne(emailNotifications.status, 'sent')))
      .returning({ id: emailNotifications.id });
    return rows.length === 1;
  }

  async markSent(tx: Tx, id: string, now: Date): Promise<void> {
    await tx
      .update(emailNotifications)
      .set({ status: 'sent', sentAt: now, lastError: null, updatedAt: now })
      .where(eq(emailNotifications.id, id));
  }

  async markError(
    tx: Executor,
    id: string,
    status: 'retrying' | 'failed',
    error: string,
    now: Date,
  ): Promise<void> {
    await tx
      .update(emailNotifications)
      .set({ status, lastError: error.slice(0, 500), updatedAt: now })
      .where(eq(emailNotifications.id, id));
  }

  async create(
    tx: Tx,
    order: OrderRow,
    type: 'order_confirmed' | 'refund_completed',
    now: Date,
  ): Promise<string> {
    const [row] = await tx
      .insert(emailNotifications)
      .values({ orderId: order.id, type, toEmail: order.email, createdAt: now, updatedAt: now })
      .returning({ id: emailNotifications.id });
    if (row === undefined) throw new Error('email insert returned no row');
    return row.id;
  }
}
