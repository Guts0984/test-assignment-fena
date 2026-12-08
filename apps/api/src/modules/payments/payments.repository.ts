import {
  customers,
  discountCoupons,
  emailNotifications,
  orders,
  paymentAttempts,
  type Tx,
} from '@fena/db';
import type { OrderState } from '@fena/domain';
import { Injectable } from '@nestjs/common';
import { and, eq, gt, isNull, sql } from 'drizzle-orm';
import type { OrderRow } from '../orders/orders.repository.js';

type FailureReason = 'card_declined' | 'insufficient_funds' | 'authentication_failed';

/** Payment-side writes; all run inside the payment transaction. */
@Injectable()
export class PaymentsRepository {
  /** Row lock: serialises payments for one order against each other and against expiry. */
  async lockOwned(tx: Tx, orderId: string, customerId: string): Promise<OrderRow | null> {
    const [row] = await tx
      .select()
      .from(orders)
      .where(and(eq(orders.id, orderId), eq(orders.customerId, customerId)))
      .for('update');
    return row ?? null;
  }

  async addAttempt(
    tx: Tx,
    attempt: {
      readonly orderId: string;
      readonly outcome: 'success' | 'failure';
      readonly failureReason: FailureReason | null;
      readonly idempotencyKey: string;
      readonly at: Date;
    },
  ): Promise<string> {
    const [row] = await tx
      .insert(paymentAttempts)
      .values({
        orderId: attempt.orderId,
        outcome: attempt.outcome,
        failureReason: attempt.failureReason,
        idempotencyKey: attempt.idempotencyKey,
        createdAt: attempt.at,
      })
      .returning({ id: paymentAttempts.id });
    if (row === undefined) throw new Error('attempt insert returned no row');
    return row.id;
  }

  /**
   * Conditional UPDATE on the expected state AND the deadline — checked in SQL,
   * independent of whether the expiry job ran [R-PAY-2, R-EXP-3].
   */
  async applyTransition(
    tx: Tx,
    change: {
      readonly orderId: string;
      readonly from: OrderState;
      readonly to: OrderState;
      readonly now: Date;
      readonly paid: boolean;
    },
  ): Promise<boolean> {
    const rows = await tx
      .update(orders)
      .set({ ...change.to, updatedAt: change.now, ...(change.paid ? { paidAt: change.now } : {}) })
      .where(
        and(
          eq(orders.id, change.orderId),
          eq(orders.orderStatus, change.from.orderStatus),
          eq(orders.paymentStatus, change.from.paymentStatus),
          gt(orders.expiresAt, change.now),
        ),
      )
      .returning({ id: orders.id });
    return rows.length === 1;
  }

  /** Single-use coupon, consumed atomically on payment [R-CPN-5]. False if already used. */
  async consumeCoupon(tx: Tx, couponId: string, orderId: string, now: Date): Promise<boolean> {
    const rows = await tx
      .update(discountCoupons)
      .set({ usedAt: now, usedOrderId: orderId })
      .where(and(eq(discountCoupons.id, couponId), isNull(discountCoupons.usedAt)))
      .returning({ id: discountCoupons.id });
    return rows.length === 1;
  }

  async incrementCompleted(tx: Tx, customerId: string): Promise<void> {
    await tx
      .update(customers)
      .set({ completedOrdersCount: sql`${customers.completedOrdersCount} + 1` })
      .where(eq(customers.id, customerId));
  }

  async queueConfirmationEmail(tx: Tx, order: OrderRow, now: Date): Promise<string> {
    const [row] = await tx
      .insert(emailNotifications)
      .values({
        orderId: order.id,
        type: 'order_confirmed',
        toEmail: order.email,
        createdAt: now,
        updatedAt: now,
      })
      .returning({ id: emailNotifications.id });
    if (row === undefined) throw new Error('email insert returned no row');
    return row.id;
  }
}
