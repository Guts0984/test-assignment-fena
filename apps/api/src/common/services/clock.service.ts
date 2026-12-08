import { Injectable } from '@nestjs/common';

/** Time source; tests override it to control expiry and lockout windows. */
@Injectable()
export class ClockService {
  now(): Date {
    return new Date();
  }
}
