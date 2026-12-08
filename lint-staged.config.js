// Runs inside the toolbox (see .husky/pnpm.sh). ESLint 10 resolves each file's
// nearest eslint.config.js, so per-workspace configs apply.
export default {
  '{apps,packages}/**/*.{ts,tsx,js,mjs}': ['eslint --fix', 'prettier --write'],
  '*.{json,yml,yaml,css}': 'prettier --write',
};
