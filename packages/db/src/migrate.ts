// One-shot `migrate` service: apply migrations, then the idempotent seed.
import argon2 from 'argon2';
import { createDb } from './client.js';
import { runMigrations } from './migrator.js';
import { DEMO_PASSWORD } from './seed/data.js';
import { seed } from './seed/seed.js';

const url = process.env.DATABASE_URL;
if (url === undefined || url === '') {
  throw new Error('DATABASE_URL is required');
}
const reset = process.env.SEED_RESET === 'true';

const { db, close } = createDb(url, {
  max: 1,
  statementTimeoutMs: 60_000,
  applicationName: 'migrate',
});
try {
  await runMigrations(db);
  // Same params as the API's PasswordService (docs/server.md §4).
  const passwordHash = await argon2.hash(DEMO_PASSWORD, {
    type: argon2.argon2id,
    memoryCost: 19_456,
    timeCost: 2,
    parallelism: 1,
  });
  const counts = await seed(db, { passwordHash, reset });
  process.stdout.write(`${JSON.stringify({ msg: 'migrate+seed done', reset, ...counts })}\n`);
} finally {
  await close();
}
