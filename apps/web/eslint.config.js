import { createConfig } from '@fena/config/eslint';

export default createConfig({
  dirname: import.meta.dirname,
  functional: true,
  browser: true,
  ignores: ['next-env.d.ts'],
});
