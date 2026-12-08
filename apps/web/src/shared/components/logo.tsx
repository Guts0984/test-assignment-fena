import { Armchair } from 'lucide-react';
import Link from 'next/link';

export const Logo = () => (
  <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight">
    <span className="bg-primary text-primary-foreground grid size-8 place-items-center rounded-lg">
      <Armchair className="size-4" aria-hidden />
    </span>
    <span>Fena Shop</span>
  </Link>
);
