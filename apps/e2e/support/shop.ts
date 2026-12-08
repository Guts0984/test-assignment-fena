import { expect, type Page } from '@playwright/test';
import { z } from 'zod';

type Item = { readonly productId: string; readonly quantity: number };

// Only the fields the tests read; parsing fails loudly if the BFF's response shape changes.
const orderSchema = z.object({
  id: z.uuid(),
  number: z.string(),
  paymentStatus: z.string(),
  totalMinor: z.number(),
});
type Order = z.infer<typeof orderSchema>;
const productSchema = z.object({ stock: z.object({ remaining: z.number().nullable() }) });

const ORIGIN = process.env.BASE_URL ?? 'http://nginx';

/** Places an order through the BFF (same path as the checkout button) — for setup steps. */
export const placeOrder = async (
  page: Page,
  email: string,
  items: readonly Item[],
  couponCode?: string,
): Promise<Order> => {
  const res = await page.request.post('/api/orders', {
    headers: { Origin: ORIGIN, 'Idempotency-Key': crypto.randomUUID() },
    data: { email, items, ...(couponCode === undefined ? {} : { couponCode }) },
  });
  expect(res.status(), await res.text()).toBe(201);
  return orderSchema.parse(await res.json());
};

export const orderStatus = async (page: Page, id: string): Promise<string> => {
  const res = await page.request.get(`/api/views/order/${id}`);
  return orderSchema.parse(await res.json()).paymentStatus;
};

export const remainingStock = async (page: Page, productId: string): Promise<number | null> => {
  const res = await page.request.get(`/api/products/${productId}`);
  return productSchema.parse(await res.json()).stock.remaining;
};

/** Adds `quantity` of a product from its card on the catalogue. */
export const addFromCatalogue = async (page: Page, name: string, quantity = 1): Promise<void> => {
  const card = page.getByRole('article').filter({ has: page.getByRole('heading', { name }) });
  for (let i = 1; i < quantity; i += 1) {
    await card.getByRole('button', { name: 'Increase quantity' }).click();
  }
  await card.getByRole('button', { name: `Add ${name} to cart` }).click();
};
