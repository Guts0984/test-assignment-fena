'use client';

import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { type IntentKey, keyForIntent } from '@/shared/lib/idempotency';

/**
 * A mutation with one idempotency key per user intent: retrying the same action
 * (double click, network retry) reuses the key; after success the next action is new.
 * `scope` (e.g. the order id) is part of the intent, so the same vars on another order differ.
 */
export const useIntentMutation = <V, R>(
  scope: string,
  run: (vars: V, key: string) => Promise<R>,
  onDone: (result: R) => void,
) => {
  const [intent, setIntent] = useState<IntentKey | null>(null);
  const mutation = useMutation({
    mutationFn: ({ vars, key }: { readonly vars: V; readonly key: string }) => run(vars, key),
    onSuccess: (result) => {
      setIntent(null);
      onDone(result);
    },
  });
  const mutate = (vars: V) => {
    const next = keyForIntent(intent, { orderId: scope, vars });
    setIntent(next);
    mutation.mutate({ vars, key: next.key });
  };
  return { ...mutation, mutate };
};
