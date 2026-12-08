// One-shot `migrate` service entry. Block 2: Drizzle migrator + idempotent seed.
// For now it proves connectivity so compose dependency ordering is exercised.
import pg from 'pg';

const url = process.env.DATABASE_URL;
if (url === undefined || url === '') {
  throw new Error('DATABASE_URL is required');
}

const client = new pg.Client({ connectionString: url });
await client.connect();
await client.query('select 1');
await client.end();
process.stdout.write('migrate: database reachable, no migrations yet\n');
