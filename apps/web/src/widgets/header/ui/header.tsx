import type { CustomerView } from '@fena/api-schema';
import { CartButton } from '@/entities/cart';
import { Logo } from '@/shared/ui/logo';
import { LiveIndicator } from './live-indicator';
import { DesktopNav, MobileNav } from './main-nav';
import { ThemeToggle } from './theme-toggle';
import { UnpaidBadge } from './unpaid-badge';
import { UserMenu } from './user-menu';

/** Sticky shop header: navigation, live-updates dot, cart, theme and account menu. */
export const Header = ({ customer }: { readonly customer: CustomerView }) => (
  <header className="bg-background/80 supports-[backdrop-filter]:bg-background/70 sticky top-0 z-40 border-b backdrop-blur">
    <div className="mx-auto flex h-16 max-w-6xl items-center gap-1 px-2 sm:gap-4 sm:px-4 md:px-6">
      <MobileNav ordersBadge={<UnpaidBadge />} />
      <Logo />
      <DesktopNav ordersBadge={<UnpaidBadge />} />
      <div className="ml-auto flex items-center gap-0.5 sm:gap-1">
        <LiveIndicator />
        <CartButton />
        <ThemeToggle />
        <UserMenu customer={customer} />
      </div>
    </div>
  </header>
);
