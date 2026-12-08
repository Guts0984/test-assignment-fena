import type { CustomerView } from '@fena/api-schema';
import { Info } from 'lucide-react';
import { COUNTRY_META, vatLabel } from '@/entities/customer';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/ui/tooltip';
import { SectionCard } from './section-card';

export const DeliveryCard = ({ customer }: { readonly customer: CustomerView }) => {
  const country = COUNTRY_META[customer.deliveryCountry];
  return (
    <SectionCard title="Delivery">
      <div className="flex items-center gap-3">
        <span className="text-3xl leading-none" aria-hidden>
          {country.flag}
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-medium">{country.name}</p>
          <p className="text-muted-foreground text-sm">
            VAT {vatLabel(customer.deliveryCountry)} · Paying in {customer.orderCurrency}
          </p>
        </div>
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              className="text-muted-foreground hover:text-foreground rounded-full p-2"
              aria-label="Why can’t I change this?"
            >
              <Info className="size-4" aria-hidden />
            </button>
          </TooltipTrigger>
          <TooltipContent>Set on your account</TooltipContent>
        </Tooltip>
      </div>
    </SectionCard>
  );
};
