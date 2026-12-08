import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, test } from '../support/fixtures.js';
import { placeOrder } from '../support/shop.js';
import { USERS } from '../support/users.js';

test('mobile journey: bottom-sheet cart, summary accordion, place order @mobile', async ({
  as,
}) => {
  const page = await as('emma');
  await page.goto('/products/prd_floor_lamp');
  await page.getByRole('button', { name: 'Add Arc Floor Lamp to cart' }).click();
  await page.getByRole('button', { name: /Open cart, 1 item/ }).click();
  const drawer = page.getByRole('dialog');
  await expect(drawer).toBeVisible();
  // Bottom sheet on phones: once it has slid in, it hugs the bottom edge of the viewport.
  const viewportHeight = page.viewportSize()?.height;
  await expect
    .poll(async () => {
      const box = await drawer.boundingBox();
      return Math.round((box?.y ?? 0) + (box?.height ?? 0));
    })
    .toBe(viewportHeight);
  await drawer.getByRole('link', { name: 'Checkout' }).click();

  await page.getByText('Order summary').first().click();
  await expect(page.getByText('€127.92').first()).toBeVisible(); // €104.00 + 23% VAT
  await page.getByRole('button', { name: 'Place order' }).click();
  await expect(page).toHaveURL(/\/orders\//);
  await expect(page.getByRole('button', { name: 'Simulate successful payment' })).toBeVisible();
});

test('key screens have no serious accessibility violations (axe, WCAG 2.1 AA)', async ({
  as,
  anonymous,
}) => {
  const scan = async (page: Page) => {
    const result = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
      .analyze();
    return result.violations
      .filter((v) => v.impact === 'serious' || v.impact === 'critical')
      .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
  };

  const login = await anonymous();
  await login.goto('/login');
  expect(await scan(login)).toEqual([]);

  const page = await as('alice');
  await page.goto('/');
  await expect(page.getByRole('article').first()).toBeVisible();
  expect(await scan(page)).toEqual([]);

  const order = await placeOrder(page, USERS.alice, [{ productId: 'prd_mug', quantity: 1 }]);
  await page.goto(`/orders/${order.id}`);
  await expect(page.getByRole('button', { name: 'Simulate successful payment' })).toBeVisible();
  expect(await scan(page)).toEqual([]);

  await page.goto('/orders');
  await expect(page.getByRole('tab', { name: 'All' })).toBeVisible();
  expect(await scan(page)).toEqual([]);
});
