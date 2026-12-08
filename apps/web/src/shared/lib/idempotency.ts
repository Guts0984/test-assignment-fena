/**
 * RFC 4122 v4 UUID from `crypto.getRandomValues`. Not `crypto.randomUUID()`: that one
 * exists only in secure contexts (HTTPS / localhost), so on a plain-HTTP host every
 * checkout and payment click would throw before sending anything.
 */
export const newIdempotencyKey = (): string => {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const hex = Array.from(bytes, (b, i) => {
    // Version 4 (byte 6) and RFC 4122 variant (byte 8).
    const v = i === 6 ? (b & 0x0f) | 0x40 : i === 8 ? (b & 0x3f) | 0x80 : b;
    return v.toString(16).padStart(2, '0');
  }).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
};

/**
 * One key per user intent: the same payload retried (double click, network retry)
 * reuses the key, so the server creates one order; a changed payload is a new intent.
 */
export type IntentKey = { readonly payload: string; readonly key: string };

export const keyForIntent = (
  previous: IntentKey | null,
  payload: unknown,
  newKey: () => string = newIdempotencyKey,
): IntentKey => {
  const serialised = JSON.stringify(payload);
  return previous !== null && previous.payload === serialised
    ? previous
    : { payload: serialised, key: newKey() };
};
