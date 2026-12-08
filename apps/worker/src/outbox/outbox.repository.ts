import { outbox, type Tx } from '@fena/db';
import { Injectable } from '@nestjs/common';
import { asc, eq, inArray } from 'drizzle-orm';

export type OutboxRow = typeof outbox.$inferSelect;

@Injectable()
export class OutboxRepository {
  /**
   * Claims pending rows; SKIP LOCKED lets several relays run at once without
   * picking the same row.
   */
  async claimPending(tx: Tx, limit: number): Promise<OutboxRow[]> {
    return tx
      .select()
      .from(outbox)
      .where(eq(outbox.status, 'pending'))
      .orderBy(asc(outbox.createdAt), asc(outbox.id))
      .limit(limit)
      .for('update', { skipLocked: true });
  }

  /** The rows are still locked by `claimPending`, so no status re-check is needed. */
  async markDispatched(tx: Tx, ids: readonly string[], at: Date): Promise<void> {
    if (ids.length === 0) return;
    await tx
      .update(outbox)
      .set({ status: 'dispatched', dispatchedAt: at })
      .where(inArray(outbox.id, [...ids]));
  }
}
