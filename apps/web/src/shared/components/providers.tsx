'use client';

import { environmentManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from 'next-themes';
import { NuqsAdapter } from 'nuqs/adapters/next/app';
import type { ReactNode } from 'react';
import { Toaster } from '@/shared/ui/sonner';
import { TooltipProvider } from '@/shared/ui/tooltip';
import { isApiError } from '../api/client';

const makeQueryClient = (): QueryClient =>
  new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        refetchOnWindowFocus: true,
        // Don't hammer the BFF on business errors; only retry transient ones.
        retry: (count, error) =>
          count < 2 && !(isApiError(error) && error.status < 500 && error.status > 0),
      },
    },
  });

const browser: { client?: QueryClient } = {};

/** One client per browser tab; a fresh one per server request. */
const getQueryClient = (): QueryClient => {
  if (environmentManager.isServer()) return makeQueryClient();
  // eslint-disable-next-line functional/immutable-data -- singleton per tab (TanStack Query docs)
  browser.client ??= makeQueryClient();
  return browser.client;
};

export const Providers = ({ children }: { readonly children: ReactNode }) => (
  <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
    <QueryClientProvider client={getQueryClient()}>
      <NuqsAdapter>
        <TooltipProvider delayDuration={200}>
          {children}
          <Toaster richColors closeButton position="top-center" />
        </TooltipProvider>
      </NuqsAdapter>
    </QueryClientProvider>
  </ThemeProvider>
);
