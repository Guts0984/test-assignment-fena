import type { ReactNode } from 'react';
import { UserMenu } from '@/features/auth';
import { currentCustomer } from '@/features/auth/server';
import { CartButton, CartDrawer, CartProvider } from '@/features/cart';
import { LiveIndicator } from '@/features/live';
import { UnpaidBadge } from '@/features/orders';
import { ThemeToggle } from '@/features/theme';
import { AppHeader } from '@/shared/components/app-header';

const ShopLayout = async ({ children }: { readonly children: ReactNode }) => {
  const customer = await currentCustomer();
  return (
    <CartProvider customerId={customer.id} currency={customer.orderCurrency}>
      <div className="flex min-h-dvh flex-col">
        <AppHeader
          ordersBadge={<UnpaidBadge />}
          actions={
            <>
              <LiveIndicator />
              <CartButton />
              <ThemeToggle />
              <UserMenu customer={customer} />
            </>
          }
        />
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 md:px-6 md:py-8">
          {children}
        </main>
      </div>
      <CartDrawer />
    </CartProvider>
  );
};

export default ShopLayout;
