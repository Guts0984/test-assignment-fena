import type { ReactNode } from 'react';

export const metadata = { title: 'Fena Shop', description: 'Orders module' };

const RootLayout = ({ children }: { readonly children: ReactNode }) => (
  <html lang="en-GB">
    <body>{children}</body>
  </html>
);

export default RootLayout;
