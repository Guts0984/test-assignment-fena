'use client';

import type { CustomerView } from '@fena/api-schema';
import { COUNTRY_META } from '@/entities/customer';
import { Avatar, AvatarFallback } from '@/shared/ui/avatar';
import { Button } from '@/shared/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/shared/ui/dropdown-menu';
import { SignOutItem } from './sign-out-item';

const initials = (name: string): string =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('');

export const UserMenu = ({ customer }: { readonly customer: CustomerView }) => {
  const country = COUNTRY_META[customer.deliveryCountry];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="rounded-full" aria-label="Account menu">
          <Avatar className="size-8">
            <AvatarFallback className="bg-primary/15 text-primary-ink text-xs font-semibold">
              {initials(customer.name)}
            </AvatarFallback>
          </Avatar>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel className="font-normal">
          <span className="block text-sm font-medium">{customer.name}</span>
          <span className="text-muted-foreground block truncate text-xs">{customer.email}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <div className="text-muted-foreground grid gap-1 px-2 py-1.5 text-xs">
          <span>
            <span aria-hidden>{country.flag}</span> Delivery to {country.name} · pays in{' '}
            {customer.orderCurrency}
          </span>
          <span className="tabular">
            {customer.completedOrdersCount} completed · {customer.abandonedOrdersCount} abandoned
            orders
          </span>
        </div>
        <DropdownMenuSeparator />
        <SignOutItem />
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
