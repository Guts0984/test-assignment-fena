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

  async refund(orderId: string, amountMinor: number): Promise<void> {
    await sleep(this.minMs + Math.random() * (this.maxMs - this.minMs));
    if (this.failureRate > 0 && Math.random() < this.failureRate) {
      throw new Error(`Simulated provider error refunding ${String(amountMinor)} for ${orderId}`);
    }
  }
}
