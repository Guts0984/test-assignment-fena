import { integrationPreset } from '@fena/config/vitest';
import swc from 'unplugin-swc';

// Nest DI needs emitDecoratorMetadata, which esbuild (Vite's default) can't emit → SWC.
export default integrationPreset({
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
