import { orders, refunds, type Tx } from '@fena/db';
import type { OrderState } from '@fena/domain';
import { Injectable } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';

@Injectable()
export class RefundsRepository {
  async applyTransition(
    tx: Tx,
    change: {
      readonly orderId: string;
      readonly from: OrderState;
      readonly to: OrderState;
      readonly now: Date;
    },
  ): Promise<boolean> {
    const rows = await tx
      .update(orders)
      .set({ ...change.to, updatedAt: change.now })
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

  /**
   * One refund row per order [R-REF-1]; after a failed refund the customer may
   * request again, which resets the same row.
   */
  async request(tx: Tx, orderId: string, amountMinor: number, now: Date): Promise<string> {
    const fresh = {
      status: 'requested' as const,
      amountMinor,
      attempts: 0,
      lastError: null,
      requestedAt: now,
      completedAt: null,
    };
    const [row] = await tx
      .insert(refunds)
      .values({ orderId, ...fresh })
      .onConflictDoUpdate({ target: refunds.orderId, set: fresh })
      .returning({ id: refunds.id });
    if (row === undefined) throw new Error('refund upsert returned no row');
    return row.id;
  }
}
