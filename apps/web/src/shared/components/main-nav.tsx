'use client';

import { Menu } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { type ReactNode, useState } from 'react';
import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/shared/ui/sheet';

const LINKS = [
  { href: '/', label: 'Shop', active: (p: string) => p === '/' || p.startsWith('/products') },
  { href: '/orders', label: 'Orders', active: (p: string) => p.startsWith('/orders') },
] as const;

type NavLinksProps = {
  readonly variant: 'inline' | 'sheet';
  readonly ordersBadge: ReactNode;
  readonly onNavigate?: () => void;
};

const NavLinks = ({ variant, ordersBadge, onNavigate }: NavLinksProps) => {
  const pathname = usePathname();
  return LINKS.map((link) => {
    const active = link.active(pathname);
    return (
      <Link
        key={link.href}
        href={link.href}
        aria-current={active ? 'page' : undefined}
        {...(onNavigate === undefined ? {} : { onClick: onNavigate })}
        className={cn(
          'flex items-center gap-2 rounded-md font-medium transition-colors',
          variant === 'inline' ? 'px-3 py-2 text-sm' : 'px-3 py-3 text-base',
          active ? 'bg-muted text-foreground' : 'text-muted-foreground hover:text-foreground',
        )}
      >
        {link.label}
        {link.href === '/orders' && ordersBadge}
      </Link>
    );
  });
};

/** md+: inline links next to the logo. */
export const DesktopNav = ({ ordersBadge }: { readonly ordersBadge?: ReactNode }) => (
  <nav aria-label="Main" className="ml-2 hidden items-center gap-1 md:flex">
    <NavLinks variant="inline" ordersBadge={ordersBadge} />
  </nav>
);

/** < md: a menu button opening a side sheet. */
export const MobileNav = ({ ordersBadge }: { readonly ordersBadge?: ReactNode }) => {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        className="size-10 md:hidden"
        aria-label="Open menu"
        onClick={() => {
          setOpen(true);
        }}
      >
        <Menu className="size-5" aria-hidden />
      </Button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="left" className="w-72">
          <SheetHeader>
            <SheetTitle>Menu</SheetTitle>
          </SheetHeader>
          <nav aria-label="Main" className="grid gap-1 px-4">
            <NavLinks
              variant="sheet"
              ordersBadge={ordersBadge}
              onNavigate={() => {
                setOpen(false);
              }}
            />
          </nav>
        </SheetContent>
      </Sheet>
    </>
  );
};
