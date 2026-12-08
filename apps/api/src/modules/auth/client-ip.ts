import { isIP } from 'node:net';

/**
 * Normalises the client IP the BFF forwards (from nginx X-Real-IP): IPv4-mapped IPv6
 * (::ffff:1.2.3.4) collapses to IPv4 and IPv6 is lower-cased, so one client = one bucket.
 * Returns null for anything that isn't a single valid IP (lists, ports, junk).
 */
export const normaliseClientIp = (raw: unknown): string | null => {
  if (typeof raw !== 'string') return null;
  const value = raw.trim();
  if (value.length === 0 || value.length > 45) return null;
  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(value);
  const candidate = mapped?.[1] ?? value;
  const version = isIP(candidate);
  if (version === 4) return candidate;
  if (version === 6) return candidate.toLowerCase();
  return null;
};
