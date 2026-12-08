// Steiger: the official Feature-Sliced Design linter (layers, slice isolation, public APIs).
import fsd from '@feature-sliced/steiger-plugin';
import { defineConfig } from 'steiger';

export default defineConfig([
  ...fsd.configs.recommended,
  {
    // `_app` and `_pages` are the FSD app/pages layers under Next.js: the FSD Next.js guide
    // renames them so they don't clash with Next's own `app`/`pages` routing folders.
    // Steiger still reads them as app/pages; only this naming hint doesn't know the convention.
    rules: { 'fsd/typo-in-layer-name': 'off' },
  },
]);
