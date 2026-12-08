import { type Executor, orders, refunds, type Tx } from '@fena/db';
import { Injectable } from '@nestjs/common';
import { eq, sql } from 'drizzle-orm';
import { DatabaseService } from '../infra/database.service.js';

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
}
