import type { Metadata, Viewport } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import type { ReactNode } from 'react';
import { Providers } from '@/shared/components/providers';
import './globals.css';

const sans = Geist({ subsets: ['latin'], variable: '--font-geist-sans' });
const mono = Geist_Mono({ subsets: ['latin'], variable: '--font-geist-mono' });

export const metadata: Metadata = {
  title: { default: 'Fena Shop', template: '%s · Fena Shop' },
  description: 'Furniture, electronics and more — delivered to the UK and Ireland.',
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#fafafa' },
    { media: '(prefers-color-scheme: dark)', color: '#0a0a0a' },
  ],
};

const RootLayout = ({ children }: { readonly children: ReactNode }) => (
  <html lang="en-GB" suppressHydrationWarning>
    <body className={`${sans.variable} ${mono.variable} min-h-dvh font-sans`}>
      <Providers>{children}</Providers>
    </body>
  </html>
);

export default RootLayout;
