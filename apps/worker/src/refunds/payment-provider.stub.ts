import { setTimeout as sleep } from 'node:timers/promises';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.schema.js';

/** Stand-in for a payment provider's refund API: latency + configurable failures. */
@Injectable()
export class PaymentProviderStub {
  private readonly failureRate: number;
  private readonly minMs: number;
  private readonly maxMs: number;

  constructor(config: ConfigService<Env, true>) {
    this.failureRate = config.get('REFUND_FAILURE_RATE', { infer: true });
    this.minMs = config.get('REFUND_MIN_LATENCY_MS', { infer: true });
    this.maxMs = Math.max(this.minMs, config.get('REFUND_MAX_LATENCY_MS', { infer: true }));
  }

  /** Keys of refunds the "provider" already executed (a real PSP keeps these ~24 h). */
  private readonly executed = new Set<string>();

  /**
   * Like a real PSP: a repeated idempotency key returns the earlier success instead of
   * moving money again.
   */
  async refund(request: {
    readonly orderId: string;
    readonly amountMinor: number;
    readonly idempotencyKey: string;
  }): Promise<{ readonly replayed: boolean }> {
    if (this.executed.has(request.idempotencyKey)) return { replayed: true };
    await sleep(this.minMs + Math.random() * (this.maxMs - this.minMs));
    if (this.failureRate > 0 && Math.random() < this.failureRate) {
      throw new Error(
        `Simulated provider error refunding ${String(request.amountMinor)} for ${request.orderId}`,
      );
    }
    this.executed.add(request.idempotencyKey);
    return { replayed: false };
  }
}
