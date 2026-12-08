import { expect, test } from '../support/fixtures.js';
import { placeOrder } from '../support/shop.js';
import { PASSWORD, USERS } from '../support/users.js';

test('lockout is per (email, IP): the attacker is locked, the owner on another IP still signs in [R-AUTH-3]', async ({
  anonymous,
}) => {
  const attacker = await anonymous();
  await attacker.goto('/login');
  await attacker.getByLabel('Email').fill(USERS.niamh);
  const password = attacker.getByLabel('Password', { exact: true });
  const signIn = attacker.getByRole('button', { name: 'Sign in' });
  // 5 = LOGIN_MAX_FAILS_PER_PAIR (.env.example); the 6th attempt hits the lock.
  for (let i = 0; i < 5; i += 1) {
    await password.fill(`wrong-${String(i)}`);
    await signIn.click();
    await expect(attacker.getByText('Email or password is incorrect')).toBeVisible();
  }
  await password.fill('wrong-again');
  await signIn.click();
  await expect(attacker.getByText('Too many attempts', { exact: true })).toBeVisible();
  await expect(attacker.getByRole('button', { name: /Locked · \d+:\d{2}/ })).toBeDisabled();

  const owner = await anonymous();
  await owner.goto('/login');
  await owner.getByLabel('Email').fill(USERS.niamh);
  await owner.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await owner.getByRole('button', { name: 'Sign in' }).click();
  await expect(owner.getByRole('heading', { name: 'Shop', exact: true })).toBeVisible();
});

test("another customer's order is simply not found; the Orders API is not reachable from the browser", async ({
  as,
}) => {
  const alice = await as('alice');
  const order = await placeOrder(alice, USERS.alice, [{ productId: 'prd_candle', quantity: 1 }]);

  const ciara = await as('ciara');
  await ciara.goto(`/orders/${order.id}`);
  await expect(ciara.getByRole('heading', { name: 'Order not found' })).toBeVisible();
  expect((await ciara.request.get(`/api/views/order/${order.id}`)).status()).toBe(404);
  // Internal API paths don't exist on the public origin.
  expect((await ciara.request.get('/v1/health')).status()).toBe(404);
  expect((await ciara.request.get('/v1/orders')).status()).toBe(404);
});
