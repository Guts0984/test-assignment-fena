import { randomBytes, randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';

/** Id/token source; overridable in tests. Row ids come from Postgres uuidv7(). */
@Injectable()
export class IdService {
  uuid(): string {
    return randomUUID();
  }

  /** 256-bit URL-safe random token (sessions). */
  token(): string {
    return randomBytes(32).toString('base64url');
  }
}
