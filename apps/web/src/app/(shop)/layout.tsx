import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { UserMenu } from '@/features/auth';
import { getMe } from '@/features/auth/server';
import { ThemeToggle } from '@/features/theme';
import { requestContext } from '@/shared/bff/request-context';
import { AppHeader } from '@/shared/components/app-header';

const ShopLayout = async ({ children }: { readonly children: ReactNode }) => {
  const me = await getMe(await requestContext());
  if (!me.ok) {
    // Stale cookie: clear it via the BFF, then back to login.
    if (me.error.status === 401) redirect('/api/auth/expired');
    throw new Error(me.error.body.error.message);
  }
  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader
        actions={
          <>
            <ThemeToggle />
            <UserMenu customer={me.value.customer} />
          </>
        }
      />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 md:px-6 md:py-8">{children}</main>
    </div>
  );
};

export default ShopLayout;
