/** Redis pub/sub channel carrying live order updates for one customer. */
export const customerChannel = (customerId: string): string => `orders:${customerId}`;
export const CUSTOMER_CHANNEL_PATTERN = 'orders:*';
