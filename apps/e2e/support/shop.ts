import { expect, type Page } from '@playwright/test';

type Item = { readonly productId: string; readonly quantity: number };

type OrderView = {
  readonly id: string;
  readonly number: string;
  readonly paymentStatus: string;
  readonly totalMinor: number;
};

const ORIGIN = process.env.BASE_URL ?? 'http://nginx';

/** Places an order through the BFF (same path as the checkout button) — for setup steps. */
export const placeOrder = async (
  page: Page,
  email: string,
  items: readonly Item[],
  couponCode?: string,
): Promise<OrderView> => {
  const res = await page.request.post('/api/orders', {
    headers: { Origin: ORIGIN, 'Idempotency-Key': crypto.randomUUID() },
    data: { email, items, ...(couponCode === undefined ? {} : { couponCode }) },
  });
  expect(res.status(), await res.text()).toBe(201);
  return (await res.json()) as OrderView;
};

export const orderStatus = async (page: Page, id: string): Promise<string> => {
  const res = await page.request.get(`/api/views/order/${id}`);
  return ((await res.json()) as OrderView).paymentStatus;
};

export const remainingStock = async (page: Page, productId: string): Promise<number | null> => {
  const res = await page.request.get(`/api/products/${productId}`);
  return ((await res.json()) as { stock: { remaining: number | null } }).stock.remaining;
};

/** Adds `quantity` of a product from its card on the catalogue. */
export const addFromCatalogue = async (page: Page, name: string, quantity = 1): Promise<void> => {
  const card = page.getByRole('article').filter({ has: page.getByRole('heading', { name }) });
  for (let i = 1; i < quantity; i += 1) {
    await card.getByRole('button', { name: 'Increase quantity' }).click();
  }
  await card.getByRole('button', { name: `Add ${name} to cart` }).click();
};
