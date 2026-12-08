import path from 'node:path';
import type { NextConfig } from 'next';

/**
 * Content-Security-Policy for production builds. Same-origin only (the BFF serves
 * everything); 'unsafe-inline' scripts are needed for Next's inline RSC payload and
 * the theme script (a nonce-based CSP would force every page to render dynamically).
 * `next dev` is excluded: it needs eval for hot reload.
 */
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join('; ');

const config: NextConfig = {
  output: 'standalone',
  // Monorepo: trace workspace deps from the repo root into the standalone bundle.
  outputFileTracingRoot: path.join(import.meta.dirname, '../..'),
  poweredByHeader: false,
  typedRoutes: true,
  // Workspace packages ship TS sources under the @fena/source condition.
  transpilePackages: ['@fena/domain', '@fena/api-schema'],
  reactStrictMode: true,
  headers: () =>
    Promise.resolve(
      process.env.NODE_ENV === 'production'
        ? [{ source: '/:path*', headers: [{ key: 'Content-Security-Policy', value: CSP }] }]
        : [],
    ),
};

export default config;
