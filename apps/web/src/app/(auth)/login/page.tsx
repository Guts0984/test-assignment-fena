import { PackageCheck, ShieldCheck, Truck } from 'lucide-react';
import type { Metadata } from 'next';
import { LoginForm } from '@/features/auth';
import { Logo } from '@/shared/components/logo';

export const metadata: Metadata = { title: 'Sign in' };

const VALUES = [
  { icon: Truck, text: 'Delivery across the UK and Ireland' },
  { icon: ShieldCheck, text: 'Prices in your currency, VAT shown up front' },
  { icon: PackageCheck, text: 'Track every order live, refunds in a click' },
] as const;

const LoginPage = async ({ searchParams }: PageProps<'/login'>) => {
  const { next } = await searchParams;
  return (
    <main className="grid min-h-dvh md:grid-cols-2">
      <section className="from-primary relative hidden flex-col justify-between bg-gradient-to-br to-orange-800 p-10 text-white md:flex dark:to-orange-950">
        <div className="[&_a]:text-white">
          <Logo />
        </div>
        <div className="max-w-md">
          <h1 className="text-3xl font-semibold tracking-tight">
            Calm shopping for considered things.
          </h1>
          <ul className="mt-6 grid gap-3">
            {VALUES.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-white/90">
                <Icon className="size-5 shrink-0" aria-hidden />
                {text}
              </li>
            ))}
          </ul>
        </div>
        <p className="text-sm text-white/70">Fena assessment demo · no real payments</p>
      </section>

      <section className="flex flex-col items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-md">
          <div className="mb-8 md:hidden">
            <Logo />
          </div>
          <h2 className="text-2xl font-semibold tracking-tight">Welcome back</h2>
          <p className="text-muted-foreground mt-1 text-sm">
            Sign in to shop and track your orders.
          </p>
          <div className="mt-6">
            <LoginForm next={typeof next === 'string' ? next : null} />
          </div>
        </div>
      </section>
    </main>
  );
};

export default LoginPage;
