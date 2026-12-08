import type { ReactNode } from 'react';
import { CartProvider } from '@/entities/cart';
import { currentCustomer } from '@/entities/customer/index.server';
import { CartDrawer } from '@/widgets/cart-drawer';
import { Header } from '@/widgets/header';

/** Signed-in shop shell: the customer's cart, the header and the cart drawer. */
export const ShopLayout = async ({ children }: { readonly children: ReactNode }) => {
  const customer = await currentCustomer();
  return (
    <CartProvider customerId={customer.id} currency={customer.orderCurrency}>
      <div className="flex min-h-dvh flex-col">
        <Header customer={customer} />
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 md:px-6 md:py-8">
          {children}
        </main>
      </div>
      <CartDrawer />
    </CartProvider>
  );
};
