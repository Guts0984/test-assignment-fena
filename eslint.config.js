// One ESLint config for the whole monorepo. ESLint 10 looks up the config from each
// linted file upwards, so `eslint .` inside any workspace lands here.
import js from '@eslint/js';
import boundaries from 'eslint-plugin-boundaries';
import functional from 'eslint-plugin-functional';
import { defineConfig } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

// Dependency direction: domain ← api-schema ← db ← messaging ← apps; web → domain + api-schema only.
// Each workspace may import itself and the workspaces listed in `imports`.
const workspaces = {
  domain: { path: 'packages/domain', imports: [] },
  'api-schema': { path: 'packages/api-schema', imports: ['domain'] },
  db: { path: 'packages/db', imports: ['domain', 'api-schema'] },
  messaging: { path: 'packages/messaging', imports: ['domain', 'api-schema', 'db'] },
  api: { path: 'apps/api', imports: ['domain', 'api-schema', 'db', 'messaging'] },
  worker: { path: 'apps/worker', imports: ['domain', 'api-schema', 'db', 'messaging'] },
  web: { path: 'apps/web', imports: ['domain', 'api-schema'] },
  e2e: { path: 'apps/e2e', imports: ['domain', 'api-schema'] },
};

// Feature-Sliced Design inside apps/web: a layer imports only the layers below it.
// Listed top to bottom; anything else in apps/web (proxy.ts, configs) is plain `web`.
// Slice isolation and public APIs are checked by Steiger (`pnpm --filter @fena/web lint`).
const fsdLayers = [
  ['web-routes', 'apps/web/app'], // Next routing folder: one-line re-exports of _app and _pages
  ['web-app', 'apps/web/src/_app'],
  ['web-pages', 'apps/web/src/_pages'],
  ['web-widgets', 'apps/web/src/widgets'],
  ['web-features', 'apps/web/src/features'],
  ['web-entities', 'apps/web/src/entities'],
  ['web-shared', 'apps/web/src/shared'],
];
const fsdPolicies = fsdLayers.map(([type], i) => ({
  from: { element: { type } },
  allow: {
    to: {
      element: {
        types: [...fsdLayers.slice(i).map(([below]) => below), ...workspaces.web.imports],
      },
    },
  },
}));

const allWebLayers = fsdLayers.map(([type]) => type);
const boundaryPolicies = [
  ...Object.entries(workspaces).map(([type, { imports }]) => ({
    from: { element: { type } },
    allow: { to: { element: { types: [type, ...imports] } } },
  })),
  // proxy.ts may use any web layer.
  { from: { element: { type: 'web' } }, allow: { to: { element: { types: allWebLayers } } } },
  ...fsdPolicies,
  {
    from: { element: { type: 'web-test' } },
    allow: { to: { element: { types: [...allWebLayers, ...workspaces.web.imports] } } },
  },
];

export default defineConfig(
  {
    ignores: [
      '**/dist/**',
      '**/.next/**',
      '**/coverage/**',
      '**/migrations/**',
      'apps/web/next-env.d.ts',
      // shadcn-generated vendor code.
      'apps/web/src/shared/ui/**',
      // Playwright output and local auth state.
      'apps/e2e/{playwright-report,test-results,.auth,audit}/**',
    ],
  },
  js.configs.recommended,
  tseslint.configs.strictTypeChecked,
  {
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
      globals: globals.node,
    },
    plugins: { boundaries, functional },
    settings: {
      'boundaries/root-path': import.meta.dirname,
      // First match wins: the FSD layers come before the `web` workspace that contains them.
      'boundaries/elements': [
        // Shared test helpers (MSW server, render): importable from test files only, see below.
        { type: 'web-test', pattern: 'apps/web/test' },
        ...fsdLayers.map(([type, pattern]) => ({ type, pattern })),
        ...Object.entries(workspaces).map(([type, { path }]) => ({ type, pattern: path })),
      ],
      // Workspace imports (`@fena/*`) resolve to their source files, so boundaries sees real paths.
      'import/resolver': {
        typescript: {
          alwaysTryTypes: true,
          conditionNames: ['@fena/source', 'types', 'import', 'default'],
        },
        node: true,
      },
    },
    rules: {
      'boundaries/dependencies': [
        'error',
        {
          default: 'disallow',
          policies: boundaryPolicies,
        },
      ],
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      eqeqeq: ['error', 'always'],
      'no-console': 'error',
    },
  },
  {
    // Functional style everywhere except the Nest apps and the Playwright runner.
    files: ['packages/**/*.ts', 'apps/web/**/*.{ts,tsx}'],
    rules: {
      'functional/immutable-data': 'error',
      'functional/no-let': 'warn',
      'functional/no-classes': 'error',
      'functional/no-this-expressions': 'error',
    },
  },
  {
    files: ['apps/api/**/*.ts', 'apps/worker/**/*.ts'],
    rules: {
      // Nest idioms: empty decorated module classes, static mappers.
      '@typescript-eslint/no-extraneous-class': 'off',
      // Nest option types are classes (e.g. NestApplicationContextOptions); literals are the documented usage.
      '@typescript-eslint/no-unsafe-class-instance-assignment': 'off',
    },
  },
  {
    files: ['apps/web/**/*.{ts,tsx}'],
    languageOptions: { globals: globals.browser },
    rules: {
      // BFF route helpers end a request by throwing its error response (shared/api/server/route-handler.ts).
      '@typescript-eslint/only-throw-error': [
        'error',
        { allow: [{ from: 'package', package: 'next', name: 'NextResponse' }] },
      ],
    },
  },
  {
    // Tests: allow local mutation (builders, mocks) and loosen unsafe-* for expect().
    files: ['**/*.test.{ts,tsx}', '**/test/**/*.{ts,tsx}'],
    rules: {
      'functional/immutable-data': 'off',
      'functional/no-let': 'off',
      'functional/no-classes': 'off', // browser API stubs (ResizeObserver)
      '@typescript-eslint/no-unsafe-assignment': 'off',
      '@typescript-eslint/no-unsafe-member-access': 'off',
      '@typescript-eslint/no-unsafe-call': 'off',
      '@typescript-eslint/no-unsafe-argument': 'off',
      // Only tests may import the shared test helpers.
      'boundaries/dependencies': [
        'error',
        {
          default: 'disallow',
          policies: [
            ...boundaryPolicies,
            {
              from: { element: { types: allWebLayers } },
              allow: { to: { element: { type: 'web-test' } } },
            },
          ],
        },
      ],
    },
  },
  {
    // Plain JS config files are not part of any TS project.
    files: ['**/*.{js,mjs,cjs}'],
    extends: [tseslint.configs.disableTypeChecked],
  },
);
