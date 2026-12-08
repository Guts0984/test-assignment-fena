import { z } from 'zod';

const isControl = (code: number): boolean => code < 0x20 || code === 0x7f;

/** True when the text has no ASCII control characters (NUL, CR/LF, ESC, DEL, …). */
export const hasNoControlChars = (s: string): boolean =>
  !Array.from({ length: s.length }, (_, i) => s.charCodeAt(i)).some(isControl);

/**
 * Free-text input from clients (ids, codes, search, cursors). Control characters are
 * never legitimate here, and Postgres rejects NUL outright (SQLSTATE 22021) — reject
 * them at the boundary as a 400 instead of letting them reach SQL.
 */
export const inputText = () =>
  z.string().refine(hasNoControlChars, { error: 'Must not contain control characters' });
