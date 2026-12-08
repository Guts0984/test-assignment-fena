import { emailNotifications, type Executor, orders, refunds, type Tx } from '@fena/db';
import type { OrderState } from '@fena/domain';
import { Injectable } from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';
import { DatabaseService } from '../infra/database.service.js';

export type RefundRow = typeof refunds.$inferSelect;
export type OrderRow = typeof orders.$inferSelect;

@Injectable()
export class RefundsRepository {
  constructor(private readonly database: DatabaseService) {}

  async findWithOrder(refundId: string, tx: Executor = this.database.db) {
    const [row] = await tx
      .select({ refund: refunds, order: orders })
      .from(refunds)
      .innerJoin(orders, eq(orders.id, refunds.orderId))
      .where(eq(refunds.id, refundId))
      .limit(1);
    return row ?? null;
  }

  async countAttempt(refundId: string): Promise<void> {
    await this.database.db
      .update(refunds)
      .set({ attempts: sql`${refunds.attempts} + 1` })
      .where(eq(refunds.id, refundId));
  }

  async recordError(tx: Executor, refundId: string, error: string, failed: boolean): Promise<void> {
    await tx
      .update(refunds)
      .set({ lastError: error.slice(0, 500), ...(failed ? { status: 'failed' as const } : {}) })
      .where(eq(refunds.id, refundId));
  }

  async markSucceeded(tx: Tx, refundId: string, now: Date): Promise<void> {
    await tx
      .update(refunds)
      .set({ status: 'succeeded', completedAt: now, lastError: null })
      .where(eq(refunds.id, refundId));
  }

  /** Conditional UPDATE on the expected state (no-op if already moved on). */
  async applyTransition(
    tx: Tx,
    change: {
      readonly orderId: string;
      readonly from: OrderState;
      readonly to: OrderState;
      readonly now: Date;
      readonly refunded: boolean;
    },
  ): Promise<boolean> {
    const rows = await tx
      .update(orders)
      .set({
        ...change.to,
        updatedAt: change.now,
        ...(change.refunded ? { refundedAt: change.now } : {}),
      })
      .where(
        and(
          eq(orders.id, change.orderId),
          eq(orders.orderStatus, change.from.orderStatus),
          eq(orders.paymentStatus, change.from.paymentStatus),
        ),
      )
      .returning({ id: orders.id });
    return rows.length === 1;
  }

  async queueRefundEmail(tx: Tx, order: OrderRow, now: Date): Promise<string> {
    const [row] = await tx
      .insert(emailNotifications)
      .values({
        orderId: order.id,
        type: 'refund_completed',
        toEmail: order.email,
        createdAt: now,
        updatedAt: now,
      })
      .returning({ id: emailNotifications.id });
    if (row === undefined) throw new Error('email insert returned no row');
    return row.id;
  }
}
