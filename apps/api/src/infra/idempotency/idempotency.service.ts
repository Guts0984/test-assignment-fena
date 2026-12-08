import { createHash } from 'node:crypto';
import { type Executor, idempotencyKeys, type Tx } from '@fena/db';
import { Injectable } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { isUniqueViolation } from '../database/pg-errors.js';
import { DatabaseService } from '../database/database.service.js';

export type IdempotencyScope = 'orders.create' | 'orders.pay' | 'orders.refund';

export type IdempotencyRecord = {
  readonly requestHash: string;
  readonly responseStatus: number;
  readonly responseBody: unknown;
};

type Ref = { readonly customerId: string; readonly scope: IdempotencyScope; readonly key: string };

/** JSON with sorted keys, so semantically equal bodies hash the same. */
const canonical = (value: unknown): string => {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (typeof value === 'object' && value !== null) {
    const entries = Object.entries(value)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(',')}}`;
  }
  return JSON.stringify(value);
};

export const PK_CONSTRAINT = 'idempotency_keys_customer_id_scope_key_pk';

/**
 * Idempotency-Key storage [R-ORD-3, R-PAY-4]: one row per (customer, scope, key).
 * The row is claimed FIRST inside the use-case transaction, so a concurrent request
 * with the same key waits on the primary key and then replays; a failed request rolls
 * the claim back and may be retried with the same key.
 */
@Injectable()
export class IdempotencyService {
  constructor(private readonly database: DatabaseService) {}

  hash(body: unknown): string {
    return createHash('sha256').update(canonical(body)).digest('hex');
  }

  async find(ref: Ref, tx: Executor = this.database.db): Promise<IdempotencyRecord | null> {
    const [row] = await tx
      .select({
        requestHash: idempotencyKeys.requestHash,
        responseStatus: idempotencyKeys.responseStatus,
        responseBody: idempotencyKeys.responseBody,
      })
      .from(idempotencyKeys)
      .where(
        and(
          eq(idempotencyKeys.customerId, ref.customerId),
          eq(idempotencyKeys.scope, ref.scope),
          eq(idempotencyKeys.key, ref.key),
        ),
      )
      .limit(1);
    return row ?? null;
  }

  /** Claims the key in `tx` (blocks while another transaction holds the same key). */
  async claim(tx: Tx, ref: Ref, requestHash: string): Promise<void> {
    await tx.insert(idempotencyKeys).values({
      ...ref,
      requestHash,
      responseStatus: 0,
      responseBody: {},
    });
  }

  async complete(tx: Tx, ref: Ref, status: number, body: unknown): Promise<void> {
    await tx
      .update(idempotencyKeys)
      .set({ responseStatus: status, responseBody: body })
      .where(
        and(
          eq(idempotencyKeys.customerId, ref.customerId),
          eq(idempotencyKeys.scope, ref.scope),
          eq(idempotencyKeys.key, ref.key),
        ),
      );
  }

  isKeyConflict(error: unknown): boolean {
    return isUniqueViolation(error, PK_CONSTRAINT);
  }
}
