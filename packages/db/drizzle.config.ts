import { defineConfig } from 'drizzle-kit';

// Generation only (`pnpm db:generate`); migrations are applied by src/migrate.ts.
export default defineConfig({
  dialect: 'postgresql',
  schema: './src/schema/index.ts',
  out: './migrations',
  strict: true,
  verbose: true,
});
