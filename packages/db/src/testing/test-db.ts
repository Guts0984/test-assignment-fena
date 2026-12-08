// Integration-test databases (docs/db.md §6): migrate a template once per run,
// then give each test file its own clone — fast, isolated, never the dev DB.
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { createDb, type DbHandle } from '../client.js';
import { runMigrations } from '../migrator.js';

export const TEMPLATE_DB = 'fena_template';

/** Same server and credentials, different database (resolving an absolute path keeps auth + host). */
const withDatabase = (url: string, database: string): string =>
  new URL(`/${database}${new URL(url).search}`, url).toString();

const adminUrl = (): string => {
  const url = process.env.DATABASE_URL;
  if (url === undefined || url === '') {
    throw new Error('DATABASE_URL must point at the test Postgres (compose.test.yaml)');
  }
  return url;
};

const runAdmin = async (statements: readonly string[]): Promise<void> => {
  const client = new pg.Client({ connectionString: adminUrl() });
  await client.connect();
  try {
    for (const statement of statements) {
      await client.query(statement);
    }
  } finally {
    await client.end();
  }
};

/** Vitest globalSetup: (re)create and migrate the template database. */
export const prepareTemplateDb = async (): Promise<void> => {
  await runAdmin([
    `DROP DATABASE IF EXISTS ${TEMPLATE_DB} WITH (FORCE)`,
    `CREATE DATABASE ${TEMPLATE_DB}`,
  ]);
  const handle = createDb(withDatabase(adminUrl(), TEMPLATE_DB), { max: 1 });
  try {
    await runMigrations(handle.db);
  } finally {
    await handle.close();
  }
};

export type TestDb = DbHandle & { readonly url: string; readonly drop: () => Promise<void> };

/** A fresh migrated database cloned from the template. Call `drop()` in afterAll. */
export const createTestDb = async (): Promise<TestDb> => {
  const name = `test_${randomUUID().replaceAll('-', '')}`;
  await runAdmin([`CREATE DATABASE ${name} TEMPLATE ${TEMPLATE_DB}`]);
  const url = withDatabase(adminUrl(), name);
  const handle = createDb(url, { max: 5 });
  return {
    ...handle,
    url,
    drop: async () => {
      await handle.close();
      await runAdmin([`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`]);
    },
  };
};

/** A fresh, completely empty database (no migrations) — for migration tests. */
export const createEmptyDb = async (): Promise<TestDb> => {
  const name = `empty_${randomUUID().replaceAll('-', '')}`;
  await runAdmin([`CREATE DATABASE ${name}`]);
  const url = withDatabase(adminUrl(), name);
  const handle = createDb(url, { max: 2 });
  return {
    ...handle,
    url,
    drop: async () => {
      await handle.close();
      await runAdmin([`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`]);
    },
  };
};
