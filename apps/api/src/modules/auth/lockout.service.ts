import { createHash } from 'node:crypto';
import { normaliseEmail } from '@fena/domain';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RateLimiterRedis, RateLimiterRes } from 'rate-limiter-flexible';
import type { Env } from '../../config/env.schema.js';
import { RedisService } from '../../infra/redis/redis.service.js';

export type AttemptDecision =
  { readonly allowed: true } | { readonly allowed: false; readonly retryAfterSeconds: number };

/**
 * Brute-force protection [R-AUTH-3, R-AUTH-4], two limiters per window:
 *  - per (email, IP) pair: too many attempts that weren't successful logins → that PAIR is
 *    locked for a window. The real owner logging in from any other IP is unaffected.
 *  - per IP across all emails (credential stuffing): too many → the IP is locked for login.
 * Never keyed on email alone; every key expires.
 *
 * An attempt is counted BEFORE the password is verified (each `consume` is atomic in Redis),
 * so a parallel burst can't run more guesses than the limit (docs/BUGS_FOUND.md #1).
 */
@Injectable()
export class LockoutService {
  private readonly byPair: RateLimiterRedis;
  private readonly byIp: RateLimiterRedis;

  constructor(redis: RedisService, config: ConfigService<Env, true>) {
    const window = config.get('LOGIN_WINDOW_SECONDS', { infer: true });
    const limiter = (keyPrefix: string, points: number) =>
      new RateLimiterRedis({
        storeClient: redis.client,
        keyPrefix,
        points,
        duration: window,
        blockDuration: window,
      });
    this.byPair = limiter('login:pair', config.get('LOGIN_MAX_FAILS_PER_PAIR', { infer: true }));
    this.byIp = limiter('login:ip', config.get('LOGIN_MAX_FAILS_PER_IP', { infer: true }));
  }

  /** Reserves one attempt. The pair is checked first, so a locked pair never uses the IP's budget. */
  async acquire(email: string, ip: string): Promise<AttemptDecision> {
    try {
      await this.byPair.consume(pairKey(email, ip));
      await this.byIp.consume(ip);
      return { allowed: true };
    } catch (error) {
      if (!(error instanceof RateLimiterRes)) throw error; // Redis down → 500, never "allowed"
      return { allowed: false, retryAfterSeconds: Math.ceil(error.msBeforeNext / 1000) };
    }
  }

  /** A successful login gives its slot back: reset the pair, return the IP's attempt. */
  async releaseOnSuccess(email: string, ip: string): Promise<void> {
    await this.byPair.delete(pairKey(email, ip));
    await this.byIp.reward(ip);
  }
}

/** The email is hashed so raw addresses never appear in Redis keys. */
const pairKey = (email: string, ip: string): string =>
  `${createHash('sha256').update(normaliseEmail(email)).digest('hex')}:${ip}`;
