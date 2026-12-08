import { Injectable } from '@nestjs/common';

/** Time source; tests override it. */
@Injectable()
export class ClockService {
  now(): Date {
    return new Date();
  }
}
