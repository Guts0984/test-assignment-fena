import { describe, expect, it } from 'vitest';
import { formatDuration } from '@/shared/lib/duration';

describe('formatDuration', () => {
  it('pluralises and never rounds a short window up to a wrong minute count', () => {
    expect([600, 60, 15, 90, 1].map(formatDuration)).toEqual([
      '10 minutes',
      '1 minute',
      '15 seconds',
      '90 seconds',
      '1 second',
    ]);
  });
});
