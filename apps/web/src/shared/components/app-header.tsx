import type { ReactNode } from 'react';
import { Logo } from './logo';
import { DesktopNav, MobileNav } from './main-nav';

/** Sticky header; feature widgets (cart, theme, user menu, badges) are passed in by the layout. */
export const AppHeader = ({
  actions,
  ordersBadge,
}: {
  readonly actions: ReactNode;
  readonly ordersBadge?: ReactNode;
}) => (
  <header className="bg-background/80 supports-[backdrop-filter]:bg-background/70 sticky top-0 z-40 border-b backdrop-blur">
    <div className="mx-auto flex h-16 max-w-6xl items-center gap-1 px-2 sm:gap-4 sm:px-4 md:px-6">
      <MobileNav ordersBadge={ordersBadge} />
      <Logo />
      <DesktopNav ordersBadge={ordersBadge} />
      <div className="ml-auto flex items-center gap-0.5 sm:gap-1">{actions}</div>
    </div>
  </header>
);
