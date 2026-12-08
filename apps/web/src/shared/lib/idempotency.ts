/**
 * One key per user intent: the same payload retried (double click, network retry)
 * reuses the key, so the server creates one order; a changed payload is a new intent.
 */
export type IntentKey = { readonly payload: string; readonly key: string };

export const keyForIntent = (
  previous: IntentKey | null,
  payload: unknown,
  newKey: () => string = () => crypto.randomUUID(),
): IntentKey => {
  const serialised = JSON.stringify(payload);
  return previous !== null && previous.payload === serialised
    ? previous
    : { payload: serialised, key: newKey() };
};
