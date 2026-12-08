// @vitest-environment jsdom
import type { ProductView } from '@fena/contracts';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import type { ReactNode } from 'react';
import { Toaster } from 'sonner';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { CartButton, CartDrawer, CartProvider } from '@/features/cart';
import { TooltipProvider } from '@/shared/ui/tooltip';
import { ProductCard } from './product-card';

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

const server = setupServer(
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
beforeAll(() => {
  server.listen();
});
afterEach(() => {
  window.localStorage.clear();
});
afterAll(() => {
  server.close();
});

const Shell = ({ children }: { readonly children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient()}>
    <TooltipProvider>
      <CartProvider customerId="cus_alice" currency="GBP">
        <CartButton />
        {children}
        <CartDrawer />
        <Toaster />
      </CartProvider>
    </TooltipProvider>
  </QueryClientProvider>
);

describe('ProductCard', () => {
  it('shows availability and blocks adding unbuyable products [R-STOCK-1, R-PRICE-2]', () => {
    render(
      <Shell>
        <ProductCard product={product({ stock: { availability: 'out_of_stock', remaining: 0 } })} />
        <ProductCard
          product={product({
            id: 'prd_lamp',
            name: 'Lamp',
            unitPriceMinor: null,
            unitPriceInclVatMinor: null,
            stock: { availability: 'not_sold_in_currency', remaining: null },
          })}
        />
        <ProductCard
          product={product({
            id: 'prd_sofa',
            name: 'Sofa',
            stock: { availability: 'low_stock', remaining: 2 },
          })}
        />
      </Shell>,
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
    render(
      <Shell>
        <ProductCard product={product()} />
      </Shell>,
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
