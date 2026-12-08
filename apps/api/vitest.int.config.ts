import { integrationConfig } from '../../vitest.shared.js';
import swc from 'unplugin-swc';

// Nest DI needs emitDecoratorMetadata, which esbuild (Vite's default) can't emit → SWC.
export default integrationConfig({
  plugins: [
    swc.vite({
      module: { type: 'es6' },
      jsc: {
        target: 'es2022',
        parser: { syntax: 'typescript', decorators: true },
        transform: { legacyDecorator: true, decoratorMetadata: true },
      },
    }),
  ],
  test: { globalSetup: ['./test/support/global-setup.ts'] },
});
