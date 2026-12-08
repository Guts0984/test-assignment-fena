import path from 'node:path';
import type { NextConfig } from 'next';

const config: NextConfig = {
  output: 'standalone',
  // Monorepo: trace workspace deps from the repo root into the standalone bundle.
  outputFileTracingRoot: path.join(import.meta.dirname, '../..'),
  poweredByHeader: false,
  typedRoutes: true,
  // Workspace packages ship TS sources under the @fena/source condition.
  transpilePackages: ['@fena/domain', '@fena/contracts'],
  reactStrictMode: true,
};

export default config;
