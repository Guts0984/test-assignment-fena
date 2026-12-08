import type { OrderUpdatedEvent } from '@fena/api-schema';

/**
 * Toast copy for changes the customer didn't trigger in this tab (worker-driven:
 * expiry, refund outcome). Their own clicks already show feedback, so those are null.
 */
export const liveToast = (e: OrderUpdatedEvent): string | null => {
  switch (e.eventType) {
    case 'expired':
      return 'An unpaid order expired and its items were released.';
    case 'refund_completed':
      return 'Your refund is complete.';
    case 'refund_failed':
      return 'A refund could not be completed. You can request it again.';
    default:
      return null;
  }
};
