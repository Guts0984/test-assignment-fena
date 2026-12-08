'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/shared/lib/cn';

const LINKS = [
  { href: '/', label: 'Shop', active: (p: string) => p === '/' || p.startsWith('/products') },
  { href: '/orders', label: 'Orders', active: (p: string) => p.startsWith('/orders') },
] as const;

export const MainNav = () => {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="ml-2 flex items-center gap-1">
      {LINKS.map((link) => {
        const active = link.active(pathname);
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'rounded-md px-3 py-2 text-sm font-medium transition-colors',
              active ? 'bg-muted text-foreground' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
};
