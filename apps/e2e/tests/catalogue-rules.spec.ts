import { expect, test } from '../support/fixtures.js';

test('coupon eligibility follows the cart, EUR formatting and IE VAT 23% (Liam) [R-CPN-3, R-VAT-1]', async ({
  as,
}) => {
  const page = await as('liam');
  await page.goto('/products/prd_floor_lamp');
  await expect(page.getByText('€104.00')).toBeVisible();
  await page.getByRole('button', { name: 'Add Arc Floor Lamp to cart' }).click();

  await page.goto('/checkout');
  await expect(page.getByRole('radio', { name: /ELEC15/ })).toBeDisabled();
  await expect(page.getByText('No electronics items in your cart')).toBeVisible();

  await page.goto('/products/prd_headphones');
  await page.getByRole('button', { name: 'Add Studio Headphones to cart' }).click();
  await page.goto('/checkout');
  await page.getByRole('radio', { name: /ELEC15/ }).check();
  const summary = page.getByRole('complementary');
  await expect(summary.getByText('VAT (23%)')).toBeVisible();
  // headphones €139.00 −15% = €20.85 discount (line chip + discount row)
  await expect(summary.getByText('−€20.85').first()).toBeVisible();
});

test('unpriced and out-of-stock products cannot be added; backorder can (Emma, EUR) [R-PRICE-2, R-STOCK-1]', async ({
  as,
}) => {
  const page = await as('emma');
  await page.goto('/products/prd_desk');
  await expect(page.getByText('Not available in EUR').first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add Standing Desk to cart' })).toBeDisabled();

  await page.goto('/products/prd_webcam');
  await expect(page.getByText('Out of stock').first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add 4K Webcam to cart' })).toBeDisabled();

  await page.goto('/products/prd_keyboard');
  await expect(page.getByText('Backorder — ships later')).toBeVisible();
  await page.getByRole('button', { name: 'Add Mechanical Keyboard to cart' }).click();
  await expect(page.getByRole('button', { name: /Open cart, 1 item/ })).toBeVisible();
});
