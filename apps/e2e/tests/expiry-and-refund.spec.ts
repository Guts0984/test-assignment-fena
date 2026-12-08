import { expect, test } from '../support/fixtures.js';
import { findEmails } from '../support/mailpit.js';
import { orderStatus, placeOrder, remainingStock } from '../support/shop.js';
import { USERS } from '../support/users.js';

test('an unpaid order expires with no browser open and its stock comes back [R-EXP-1]', async ({
  as,
}) => {
  test.setTimeout(120_000); // waits out the whole payment window
  const page = await as('james');
  const before = await remainingStock(page, 'prd_throw');
  const order = await placeOrder(page, USERS.james, [{ productId: 'prd_throw', quantity: 2 }]);
  expect(await remainingStock(page, 'prd_throw')).toBe((before ?? 0) - 2);
  await page.context().close(); // nobody is watching: the worker must do it alone

  const fresh = await as('james');
  await expect
    .poll(() => orderStatus(fresh, order.id), { timeout: 75_000, intervals: [1000] })
    .toBe('expired');
  expect(await remainingStock(fresh, 'prd_throw')).toBe(before);

  await fresh.goto(`/orders/${order.id}`);
  await expect(fresh.getByText('Expired').first()).toBeVisible();
  await expect(fresh.getByRole('button', { name: /Simulate/ })).toHaveCount(0);
});

test('refund: confirm dialog → pending → refunded live, with a refund email [R-REF-1]', async ({
  as,
}) => {
  const page = await as('sophie');
  const order = await placeOrder(page, USERS.sophie, [{ productId: 'prd_mug', quantity: 1 }]);
  await page.goto(`/orders/${order.id}`);
  await page.getByRole('button', { name: 'Simulate successful payment' }).click();
  await expect(page.getByText('Paid', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Request full refund' }).click();
  const dialog = page.getByRole('alertdialog');
  await expect(dialog).toContainText('€');
  await dialog.getByRole('button', { name: /^Refund / }).click();
  await expect(page.getByText('Refund in progress')).toBeVisible();
  // The worker completes it; SSE updates this page without a reload.
  await expect(page.getByText('Refunded').first()).toBeVisible({ timeout: 20_000 });

  await expect
    .poll(async () => (await findEmails(USERS.sophie, `Refund for order ${order.number}`)).length)
    .toBe(1);
});
