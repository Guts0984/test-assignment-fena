import { CURRENCIES, DELIVERY_COUNTRIES } from '@fena/domain';
import { z } from 'zod';
import { isoDateTime } from './common.js';

export const loginRequestSchema = z.object({
  email: z.email().max(254),
  // Bounded so argon2 can't be fed megabytes (CPU DoS); 1+ chars, no trimming (passwords are exact).
  password: z.string().min(1).max(200),
});
export type LoginRequest = z.infer<typeof loginRequestSchema>;

export const customerViewSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.email(),
  deliveryCountry: z.enum(DELIVERY_COUNTRIES),
  orderCurrency: z.enum(CURRENCIES),
  completedOrdersCount: z.number().int().nonnegative(),
  abandonedOrdersCount: z.number().int().nonnegative(),
});
export type CustomerView = z.infer<typeof customerViewSchema>;

/** Orders API → BFF only. The BFF keeps `sessionToken` in an httpOnly cookie. */
export const sessionResponseSchema = z.object({
  sessionToken: z.string().min(32),
  expiresAt: isoDateTime,
  customer: customerViewSchema,
});
export type SessionResponse = z.infer<typeof sessionResponseSchema>;

export const meResponseSchema = z.object({ customer: customerViewSchema });
export type MeResponse = z.infer<typeof meResponseSchema>;
