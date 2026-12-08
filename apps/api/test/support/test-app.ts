// Boots the real AppModule + configureApp against a per-file cloned database and
// an isolated Redis key prefix. Only Clock/Id/mail-transport style providers are overridden.
import { randomUUID } from 'node:crypto';
import { createTestDb, type TestDb } from '@fena/db/testing';
import type { Type } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { ClockService } from '../../src/common/services/clock.service.js';
import { FakeClock } from './fake-clock.js';

export const INTERNAL_TOKEN = process.env.INTERNAL_API_TOKEN ?? 'test-internal-token';

export type TestApp = {
  readonly app: NestExpressApplication;
  readonly db: TestDb;
  readonly clock: FakeClock;
  /** supertest agent with the internal token preset (as the BFF would send it). */
  readonly api: () => ReturnType<typeof request.agent>;
  /** Raw supertest without any headers (to prove the API refuses direct calls). */
  readonly raw: () => ReturnType<typeof request>;
  readonly close: () => Promise<void>;
};

export const createTestApp = async (
  options: { readonly extraModules?: readonly Type[] } = {},
): Promise<TestApp> => {
  const db = await createTestDb();
  // Env is read once when AppModule is first imported (ConfigModule.forRoot) → set it first.
  process.env.DATABASE_URL = db.url;
  process.env.REDIS_KEY_PREFIX = `test:${randomUUID()}:`;
  process.env.QUEUE_PREFIX = `bull-test-${randomUUID()}`;
  process.env.LOG_LEVEL = 'silent';
  process.env.INTERNAL_API_TOKEN = INTERNAL_TOKEN;

  const { AppModule } = await import('../../src/app.module.js');
  const { configureApp } = await import('../../src/configure-app.js');

  const clock = new FakeClock();
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule, ...(options.extraModules ?? [])],
  })
    .overrideProvider(ClockService)
    .useValue(clock)
    .compile();

  const app = configureApp(
    moduleRef.createNestApplication<NestExpressApplication>({ bufferLogs: true }),
  );
  await app.init();
  const server = app.getHttpServer();

  return {
    app,
    db,
    clock,
    api: () => request.agent(server).set('X-Internal-Token', INTERNAL_TOKEN),
    raw: () => request(server),
    close: async () => {
      await app.close();
      await db.drop();
    },
  };
};
