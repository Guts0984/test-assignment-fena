'use client';

import { UserRound } from 'lucide-react';
import { COUNTRY_META } from '@/entities/customer';
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from '../model/demo-accounts';

/** Click-to-fill seeded customers (demo only). */
export const DemoAccounts = ({
  onPick,
}: {
  readonly onPick: (email: string, password: string) => void;
}) => (
  <section aria-labelledby="demo-accounts" className="bg-muted/40 rounded-xl border p-4">
    <h2 id="demo-accounts" className="text-sm font-medium">
      Demo accounts
    </h2>
    <p className="text-muted-foreground mt-0.5 text-xs">
      All demo accounts use <span className="font-mono">{DEMO_PASSWORD}</span>
    </p>
    <ul className="mt-3 grid gap-2 sm:grid-cols-2">
      {DEMO_ACCOUNTS.map((a) => (
        <li key={a.email}>
          <button
            type="button"
            onClick={() => {
              onPick(a.email, DEMO_PASSWORD);
            }}
            className="hover:bg-background focus-visible:ring-ring/50 flex w-full items-start gap-3 rounded-lg border bg-card p-3 text-left transition-colors focus-visible:ring-[3px] focus-visible:outline-none"
          >
            <UserRound className="text-muted-foreground mt-0.5 size-4 shrink-0" aria-hidden />
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium">{a.name}</span>
              <span className="text-muted-foreground block text-xs">
                <span aria-hidden>{COUNTRY_META[a.country].flag}</span>{' '}
                {COUNTRY_META[a.country].name} · {a.currency}
              </span>
              <span className="text-muted-foreground block truncate text-xs">{a.note}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  </section>
);
