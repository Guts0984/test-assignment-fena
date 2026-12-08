import type { ProductView } from '@fena/api-schema';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import type { ReactNode } from 'react';
import { Toaster } from 'sonner';
import { beforeEach, describe, expect, it } from 'vitest';
import { CartDrawer } from '@/widgets/cart-drawer';
import { CartButton, CartProvider } from '@/entities/cart';
import { server } from '@test/setup';
import { renderWithProviders } from '@test/dom-setup';
import { ProductTile } from './product-tile';

const product = (over: Partial<ProductView> = {}): ProductView => ({
  id: 'prd_oak_chair',
  name: 'Oak chair',
  shortDescription: 'Solid oak dining chair',
  category: 'furniture',
  currency: 'GBP',
  unitPriceMinor: 4500,
  unitPriceInclVatMinor: 5400,
  stock: { availability: 'available', remaining: 12 },
  ...over,
});

beforeEach(() => {
  server.use(
    http.post('*/api/orders/quote', () =>
      HttpResponse.json({
        currency: 'GBP',
        deliveryCountry: 'GB',
        vatRateBp: 2000,
        lines: [],
        subtotalMinor: 9000,
        discountMinor: 0,
        vatMinor: 1800,
        totalMinor: 10800,
        coupon: null,
        warnings: [],
      }),
    ),
  );
});

/** The cart around the tiles: header button, drawer and toasts, as in the shop layout. */
const renderInShop = (tiles: ReactNode) =>
  renderWithProviders(
    <CartProvider customerId="cus_alice" currency="GBP">
      <CartButton />
      {tiles}
      <CartDrawer />
      <Toaster />
    </CartProvider>,
  );

describe('ProductTile', () => {
  it('shows availability and blocks adding unbuyable products [R-STOCK-1, R-PRICE-2]', () => {
    renderInShop(
      <>
        <ProductTile product={product({ stock: { availability: 'out_of_stock', remaining: 0 } })} />
        <ProductTile
          product={product({
            id: 'prd_lamp',
            name: 'Lamp',
            unitPriceMinor: null,
            unitPriceInclVatMinor: null,
            stock: { availability: 'not_sold_in_currency', remaining: null },
          })}
        />
        <ProductTile
          product={product({
            id: 'prd_sofa',
            name: 'Sofa',
            stock: { availability: 'low_stock', remaining: 2 },
          })}
        />
      </>,
    );
    expect(screen.getByText('Out of stock')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add Oak chair to cart' })).toBeDisabled();
    expect(screen.getAllByText('Not available in GBP').length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Add Lamp to cart' })).toBeDisabled();
    expect(screen.getByText('Only 2 left')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add Sofa to cart' })).toBeEnabled();
    expect(screen.getAllByText('£45.00')).toHaveLength(2);
  });

  it('adds to the cart, shows the live quote, removes with undo, and persists', async () => {
    // jsdom doesn't apply sonner's CSS (toasts are `pointer-events: auto` over the modal sheet).
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    renderInShop(
      <>
        <ProductTile product={product()} />
      </>,
    );
    const card = screen.getByRole('article');
    await user.click(within(card).getByRole('button', { name: 'Increase quantity' }));
    await user.click(within(card).getByRole('button', { name: 'Add Oak chair to cart' }));

    expect(await screen.findByRole('button', { name: 'Open cart, 2 items' })).toBeInTheDocument();
    expect(JSON.parse(window.localStorage.getItem('fena.cart.cus_alice') ?? '{}')).toMatchObject({
      lines: [{ productId: 'prd_oak_chair', quantity: 2 }],
    });

    await user.click(screen.getByRole('button', { name: 'Open cart, 2 items' }));
    const drawer = await screen.findByRole('dialog');
    expect(within(drawer).getByText('Oak chair')).toBeInTheDocument();
    expect(await within(drawer).findByText('£108.00')).toBeInTheDocument(); // server quote total

    await user.click(within(drawer).getByRole('button', { name: 'Remove Oak chair' }));
    expect(within(drawer).getByText('Your cart is empty')).toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: 'Undo' }));
    // Clicking the toast must not dismiss the sheet.
    expect(within(await screen.findByRole('dialog')).getByText('Oak chair')).toBeInTheDocument();
  });
});
