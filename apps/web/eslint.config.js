import { createConfig } from '@fena/config/eslint';

export default createConfig({
  dirname: import.meta.dirname,
  functional: true,
  browser: true,
  // shared/ui = shadcn-generated vendor code (CLAUDE.md: never edited for feature logic).
  ignores: ['next-env.d.ts', 'src/shared/ui/**'],
});
