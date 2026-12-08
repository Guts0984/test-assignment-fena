import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.schema.js';

/** EMAIL_FAILURE_RATE: simulated transient SMTP failures (demo). Tests override `shouldFail`. */
@Injectable()
export class FailureSimulator {
  private readonly rate: number;

  constructor(config: ConfigService<Env, true>) {
    this.rate = config.get('EMAIL_FAILURE_RATE', { infer: true });
  }

  shouldFail(): boolean {
    return this.rate > 0 && Math.random() < this.rate;
  }
}
