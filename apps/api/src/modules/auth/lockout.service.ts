import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.schema.js';
import { RedisService } from '../../infra/redis/redis.service.js';

export type AttemptDecision =
  { readonly allowed: true } | { readonly allowed: false; readonly retryAfterSeconds: number };

const emailKey = (email: string): string =>
  createHash('sha256').update(email.trim().toLowerCase()).digest('hex');

/**
 * Reserve one login attempt atomically, BEFORE the password is verified.
 * Counting after verification let a parallel burst run N guesses before the first
 * failure was recorded (docs/BUGS_FOUND.md #1). Now every in-flight attempt holds a
 * slot, so at most `max` guesses are evaluated per window, however many arrive at once.
 *
 * KEYS: 1 pair counter, 2 pair lock, 3 ip counter, 4 ip lock
 * ARGV: 1 window s, 2 max per pair, 3 max per ip
 * Returns 0 if allowed, else seconds until the relevant lock expires.
 */
const ACQUIRE = `
local pairLockTtl = redis.call('TTL', KEYS[2])
local ipLockTtl = redis.call('TTL', KEYS[4])
local locked = math.max(pairLockTtl, ipLockTtl)
if locked > 0 then return locked end

local window = tonumber(ARGV[1])
local pair = redis.call('INCR', KEYS[1])
if pair == 1 then redis.call('EXPIRE', KEYS[1], window) end
local ip = redis.call('INCR', KEYS[3])
if ip == 1 then redis.call('EXPIRE', KEYS[3], window) end

if pair > tonumber(ARGV[2]) then
  redis.call('SET', KEYS[2], '1', 'EX', window)
  redis.call('DECR', KEYS[3])
  return window
end
if ip > tonumber(ARGV[3]) then
  redis.call('SET', KEYS[4], '1', 'EX', window)
  return window
end
return 0
`;

/** A successful login returns its slot: clear the pair counter, give back the IP slot. */
const RELEASE_ON_SUCCESS = `
redis.call('DEL', KEYS[1])
local ip = redis.call('DECR', KEYS[2])
if ip <= 0 then redis.call('DEL', KEYS[2]) end
return 0
`;

/**
 * Brute-force protection [R-AUTH-3, R-AUTH-4]:
 *  - per (email, IP) pair: more than N attempts that weren't successful logins within
 *    the window → that PAIR is locked. The victim from any other IP is unaffected.
 *  - per IP across all emails (credential stuffing): more than M → IP locked for login.
 * Never keyed on email alone. All keys carry TTLs.
 */
@Injectable()
export class LockoutService {
  private readonly windowSeconds: number;
  private readonly maxPerPair: number;
  private readonly maxPerIp: number;

  constructor(
    private readonly redis: RedisService,
    config: ConfigService<Env, true>,
  ) {
    this.windowSeconds = config.get('LOGIN_WINDOW_SECONDS', { infer: true });
    this.maxPerPair = config.get('LOGIN_MAX_FAILS_PER_PAIR', { infer: true });
    this.maxPerIp = config.get('LOGIN_MAX_FAILS_PER_IP', { infer: true });
  }

  private keys(email: string, ip: string) {
    const pair = `${emailKey(email)}:${ip}`;
    return {
      pairCount: `lf:${pair}`,
      pairLock: `ll:${pair}`,
      ipCount: `lfip:${ip}`,
      ipLock: `llip:${ip}`,
    };
  }

  async acquire(email: string, ip: string): Promise<AttemptDecision> {
    const k = this.keys(email, ip);
    const result = await this.redis.client.eval(
      ACQUIRE,
      4,
      k.pairCount,
      k.pairLock,
      k.ipCount,
      k.ipLock,
      String(this.windowSeconds),
      String(this.maxPerPair),
      String(this.maxPerIp),
    );
    const wait = Number(result);
    return wait > 0 ? { allowed: false, retryAfterSeconds: wait } : { allowed: true };
  }

  async releaseOnSuccess(email: string, ip: string): Promise<void> {
    const k = this.keys(email, ip);
    await this.redis.client.eval(RELEASE_ON_SUCCESS, 2, k.pairCount, k.ipCount);
  }
}
