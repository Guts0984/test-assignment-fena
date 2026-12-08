import { outbox, type Tx } from '@fena/db';
import type { OutboxType } from '@fena/platform';
import { Injectable } from '@nestjs/common';
import { and, asc, eq, inArray, sql } from 'drizzle-orm';

export type OutboxRow = typeof outbox.$inferSelect;

@Injectable()
export class OutboxRepository {
  /**
   * Claims pending rows; SKIP LOCKED lets several relays run at once without
   * picking the same row. Only types with a route are claimed.
   */
  async claimPending(tx: Tx, types: readonly OutboxType[], limit: number): Promise<OutboxRow[]> {
    return tx
      .select()
      .from(outbox)
      .where(and(eq(outbox.status, 'pending'), inArray(outbox.type, [...types])))
      .orderBy(asc(outbox.createdAt), asc(outbox.id))
      .limit(limit)
      .for('update', { skipLocked: true });
  }

  async markDispatched(tx: Tx, ids: readonly string[], at: Date): Promise<void> {
    if (ids.length === 0) return;
    await tx
      .update(outbox)
      .set({ status: 'dispatched', dispatchedAt: at })
      .where(and(inArray(outbox.id, [...ids]), sql`${outbox.status} = 'pending'`));
  }
}
