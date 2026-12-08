// Shared ESLint flat config (ESLint 10). Each workspace has its own
// eslint.config.js calling `createConfig({ dirname: import.meta.dirname, ... })`.
import path from 'node:path';
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import functional from 'eslint-plugin-functional';
import boundaries from 'eslint-plugin-boundaries';
import globals from 'globals';

const repoRoot = path.resolve(import.meta.dirname, '../../..');

/**
 * Architectural layering (CLAUDE.md "Dependency direction"):
 *   domain ← contracts ← db ← platform ← apps ; web → domain + contracts only.
 * Workspace imports (`@fena/*`) resolve through the TS resolver to real paths,
 * so the element patterns below see them as local files.
 */
const elements = [
  { type: 'domain', pattern: 'packages/domain' },
  { type: 'contracts', pattern: 'packages/contracts' },
  { type: 'db', pattern: 'packages/db' },
  { type: 'platform', pattern: 'packages/platform' },
  { type: 'config', pattern: 'packages/config' },
  { type: 'api', pattern: 'apps/api' },
  { type: 'worker', pattern: 'apps/worker' },
  { type: 'web', pattern: 'apps/web' },
  { type: 'e2e', pattern: 'apps/e2e' },
];

const allow = (from, to) => ({
  from: { element: { type: from } },
  allow: { to: { element: { types: [from, ...to] } } },
});

const layeringPolicies = [
  // Tool config files (eslint/vitest/next config) may import the shared presets.
  { from: { file: { categories: 'tooling' } }, allow: { to: { element: { type: 'config' } } } },
  allow('domain', []),
  allow('contracts', ['domain']),
  allow('db', ['domain', 'contracts']),
  allow('platform', ['domain', 'contracts', 'db']),
  allow('api', ['domain', 'contracts', 'db', 'platform']),
  allow('worker', ['domain', 'contracts', 'db', 'platform']),
  allow('web', ['domain', 'contracts']),
  allow('e2e', ['domain', 'contracts']),
  allow('config', []),
];

/** Functional-style rules for packages/* and apps/web (off in Nest apps). */
const functionalRules = {
  'functional/immutable-data': ['error', { ignoreClasses: 'fieldsOnly' }],
  'functional/no-let': 'warn',
  'functional/no-classes': 'error',
  'functional/no-this-expressions': 'error',
};

/**
 * @param {{
 *   dirname: string,
 *   functional?: boolean,
 *   node?: boolean,
 *   browser?: boolean,
 *   nest?: boolean,
 *   ignores?: string[],
 *   extra?: import('eslint').Linter.Config[],
 * }} options
 */
export const createConfig = ({
  dirname,
  functional: useFunctional = true,
  node = true,
  browser = false,
  nest = false,
  ignores = [],
  extra = [],
}) =>
  tseslint.config(
    {
      ignores: [
        '**/dist/**',
        '**/.next/**',
        '**/coverage/**',
        '**/node_modules/**',
        '**/migrations/**',
        ...ignores,
      ],
    },
    js.configs.recommended,
    ...tseslint.configs.strictTypeChecked,
    {
      languageOptions: {
        parserOptions: {
          projectService: true,
          tsconfigRootDir: dirname,
          // Nest DI reads constructor types via decorator metadata: tells
          // consistent-type-imports not to turn injected classes into `import type`.
          ...(nest ? { emitDecoratorMetadata: true, experimentalDecorators: true } : {}),
        },
        globals: { ...(node ? globals.node : {}), ...(browser ? globals.browser : {}) },
      },
      plugins: { boundaries },
      settings: {
        'boundaries/root-path': repoRoot,
        'boundaries/elements': elements,
        'boundaries/files': [{ pattern: '**/*.config.{js,mjs,ts}', category: 'tooling' }],
        'import/resolver': {
          typescript: {
            alwaysTryTypes: true,
            conditionNames: ['@fena/source', 'types', 'import', 'default'],
          },
          node: true,
        },
      },
      rules: {
        'boundaries/dependencies': ['error', { default: 'disallow', policies: layeringPolicies }],
        '@typescript-eslint/consistent-type-imports': 'error',
        '@typescript-eslint/no-non-null-assertion': 'error',
        '@typescript-eslint/no-explicit-any': 'error',
        '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
        '@typescript-eslint/no-unused-vars': [
          'error',
          { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
        ],
        eqeqeq: ['error', 'always'],
        'no-console': 'error',
      },
    },
    nest
      ? {
          files: ['**/*.ts'],
          rules: {
            // Nest idioms: empty decorated module classes, static mappers.
            '@typescript-eslint/no-extraneous-class': 'off',
            // Nest option types are classes (e.g. NestApplicationContextOptions); literals are the documented usage.
            '@typescript-eslint/no-unsafe-class-instance-assignment': 'off',
          },
        }
      : {},
    useFunctional
      ? {
          files: ['**/*.{ts,tsx}'],
          plugins: { functional },
          rules: functionalRules,
        }
      : {},
    {
      // Test files: allow test-local mutation (builders, mocks) and loosen unsafe-* for expect().
      files: ['**/*.test.{ts,tsx}', '**/test/**/*.{ts,tsx}'],
      rules: {
        'functional/immutable-data': 'off',
        'functional/no-let': 'off',
        '@typescript-eslint/no-unsafe-assignment': 'off',
        '@typescript-eslint/no-unsafe-member-access': 'off',
        '@typescript-eslint/no-unsafe-call': 'off',
        '@typescript-eslint/no-unsafe-argument': 'off',
      },
    },
    {
      // Plain JS config files are not part of any TS project.
      files: ['**/*.{js,mjs,cjs}'],
      ...tseslint.configs.disableTypeChecked,
    },
    ...extra,
  );
