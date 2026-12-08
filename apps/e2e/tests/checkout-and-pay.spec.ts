import { expect, test } from '../support/fixtures.js';
import { addFromCatalogue, placeOrder } from '../support/shop.js';
import { emailText, findEmails } from '../support/mailpit.js';
import { USERS } from '../support/users.js';

test('happy path: furniture filter, FURN20 at checkout, pay, confirmation email [R-CPN-3, R-PAY-1]', async ({
  as,
}) => {
  const page = await as('alice');
  await page.goto('/');
  await page.getByRole('tab', { name: 'Furniture' }).click();
  await expect(page).toHaveURL(/category=furniture/);
  await addFromCatalogue(page, 'Oak Frame Sofa');
  await page.getByRole('tab', { name: 'Electronics' }).click();
  await addFromCatalogue(page, 'Studio Headphones', 2);

  await page.getByRole('button', { name: /Open cart, 3 items/ }).click();
  await page.getByRole('link', { name: 'Checkout' }).click();
  await page.getByRole('radio', { name: /FURN20/ }).check();
  const summary = page.getByRole('complementary');
  await expect(summary.getByText('£768.00')).toBeVisible();

  await page.getByRole('button', { name: 'Place order' }).click();
  await expect(page).toHaveURL(/\/orders\/[0-9a-f-]{36}$/);
  const number = (await page.getByRole('heading', { level: 1 }).innerText()).replace('Order ', '');

  await page.getByRole('button', { name: 'Simulate successful payment' }).click();
  await expect(page.getByText('Paid', { exact: true })).toBeVisible();
  await expect(page.getByText('Confirmation email sent')).toBeVisible({ timeout: 20_000 });

  await expect.poll(async () => (await findEmails(USERS.alice, number)).length).toBe(1);
  const [email] = await findEmails(USERS.alice, number);
  expect(await emailText(email?.ID ?? '')).toContain('£768.00');
});

test('fail then retry before expiry; a second tab follows live over SSE [R-PAY-2]', async ({
  as,
}) => {
  const page = await as('oliver');
  const order = await placeOrder(page, USERS.oliver, [{ productId: 'prd_notebook', quantity: 1 }]);
  const watcher = await page.context().newPage();
  await Promise.all([page.goto(`/orders/${order.id}`), watcher.goto(`/orders/${order.id}`)]);
  await expect(watcher.getByRole('status', { name: 'Live updates on' })).toBeVisible();

  await page.getByRole('combobox', { name: 'Failure reason' }).click();
  await page.getByRole('option', { name: 'Insufficient funds' }).click();
  await page.getByRole('button', { name: 'Simulate failure' }).click();
  await expect(page.getByText('Payment failed: insufficient funds')).toBeVisible();
  await expect(watcher.getByText('Payment failed — retry')).toBeVisible();

  await page.getByRole('button', { name: 'Simulate successful payment' }).click();
  await expect(page.getByText('Paid', { exact: true })).toBeVisible();
  // The other tab updates without a reload.
  await expect(watcher.getByText('Paid', { exact: true })).toBeVisible();
  await expect(watcher.getByRole('button', { name: /Simulate/ })).toHaveCount(0);
});
