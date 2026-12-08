import { Injectable } from '@nestjs/common';

// The clock service exists for the integration tests. They go through the real app: HTTP request → controller → service → Postgres → response. You can't pass now in an HTTP request, so the service has to get the time from somewhere, and in a test that source must be controllable.

@Injectable()
export class ClockService {
  now(): Date {
    return new Date();
  }
}
