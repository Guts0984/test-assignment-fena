/** Controllable ClockService replacement (never real time in tests). */
export class FakeClock {
  private current: Date;

  constructor(start = new Date('2026-12-08T10:00:00.000Z')) {
    this.current = start;
  }

  now(): Date {
    return new Date(this.current);
  }

  set(date: Date): void {
    this.current = date;
  }

  advance(ms: number): void {
    this.current = new Date(this.current.getTime() + ms);
  }
}
