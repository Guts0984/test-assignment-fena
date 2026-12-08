/**
 * Local deadline (ms epoch) for an order's expiry, corrected for the gap between the
 * server clock (`serverTime` in the response) and this device's clock, measured when
 * the response arrived. A wrong laptop clock then can't show a wrong countdown.
 */
export const localDeadline = (
  expiresAt: string,
  serverTime: string,
  receivedAtMs: number,
): number => Date.parse(expiresAt) - (Date.parse(serverTime) - receivedAtMs);

export type CountdownTone = 'normal' | 'warning' | 'critical';

/** Amber under 2 minutes, rose under 30 seconds (docs/client.md §4.7). */
export const countdownTone = (secondsLeft: number): CountdownTone =>
  secondsLeft < 30 ? 'critical' : secondsLeft < 120 ? 'warning' : 'normal';
