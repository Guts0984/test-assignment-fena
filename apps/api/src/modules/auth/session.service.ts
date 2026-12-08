import { createHash, randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { z } from 'zod';
import { ClockService } from '../../common/clock.service.js';
import type { Env } from '../../config/env.schema.js';
import { RedisService } from '../../infra/redis/redis.service.js';

const sessionSchema = z.object({ customerId: z.string(), createdAt: z.string() });
export type Session = z.infer<typeof sessionSchema>;

/** Only a hash of the token is stored: a Redis dump doesn't yield usable sessions. */
const sessionKey = (token: string): string =>
  `sess:${createHash('sha256').update(token).digest('hex')}`;

/** 256-bit random token, base64url (43 chars). */
const newSessionToken = (): string => randomBytes(32).toString('base64url');
const TOKEN_SHAPE = /^[A-Za-z0-9_-]{43}$/;

/**
 * Opaque server-side sessions in Redis with a sliding TTL. Revocation = DEL (logout),
 * unlike stateless JWTs. The token is returned once, to the BFF only.
 */
@Injectable()
export class SessionService {
  private readonly ttlSeconds: number;

  constructor(
    private readonly redis: RedisService,
    private readonly clock: ClockService,
    config: ConfigService<Env, true>,
  ) {
    this.ttlSeconds = config.get('SESSION_TTL_SECONDS', { infer: true });
  }

  async create(customerId: string): Promise<{ token: string; expiresAt: Date }> {
    const token = newSessionToken();
    const now = this.clock.now();
    const session: Session = { customerId, createdAt: now.toISOString() };
    await this.redis.client.set(sessionKey(token), JSON.stringify(session), 'EX', this.ttlSeconds);
    return { token, expiresAt: new Date(now.getTime() + this.ttlSeconds * 1000) };
  }

  /** Resolves a token; refreshes the TTL when less than ~6/7 remains (sliding expiry). */
  async resolve(token: string): Promise<Session | null> {
    if (!TOKEN_SHAPE.test(token)) return null;
    const key = sessionKey(token);
    const raw = await this.redis.client.get(key);
    if (raw === null) return null;
    const parsed = sessionSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) return null;
    const ttl = await this.redis.client.ttl(key);
    if (ttl > 0 && ttl < this.ttlSeconds - Math.floor(this.ttlSeconds / 7)) {
      await this.redis.client.expire(key, this.ttlSeconds);
    }
    return parsed.data;
  }

  async revoke(token: string): Promise<void> {
    if (TOKEN_SHAPE.test(token)) await this.redis.client.del(sessionKey(token));
  }
}
