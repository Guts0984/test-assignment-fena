// Boots the real AppModule + configureApp against a per-file cloned database and
// an isolated Redis key prefix. Only Clock/Id/mail-transport style providers are overridden.
import { randomUUID } from 'node:crypto';
import { seed } from '@fena/db';
import { createTestDb, type TestDb } from '@fena/db/testing';
import type { Type } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { Redis } from 'ioredis';
import request from 'supertest';
import { ClockService } from '../../src/common/services/clock.service.js';
import { FakeClock } from './fake-clock.js';

export const INTERNAL_TOKEN = process.env.INTERNAL_API_TOKEN ?? 'test-internal-token';

export type Route = {
  readonly method: 'get' | 'post' | 'put' | 'patch' | 'delete';
  readonly path: string;
};

type Layer = { route?: { path: string; methods: Record<string, boolean> } };

const listRoutes = (app: NestExpressApplication): readonly Route[] => {
  const instance = app.getHttpAdapter().getInstance() as unknown as { router?: { stack: Layer[] } };
  return (instance.router?.stack ?? []).flatMap((layer) =>
    layer.route === undefined
      ? []
      : Object.keys(layer.route.methods)
          .filter((m): m is Route['method'] =>
            ['get', 'post', 'put', 'patch', 'delete'].includes(m),
          )
          .map((method) => ({ method, path: layer.route?.path ?? '' })),
  );
};

export type TestApp = {
  readonly app: NestExpressApplication;
  readonly db: TestDb;
  readonly clock: FakeClock;
  /** supertest agent with the internal token preset (as the BFF would send it). */
  readonly api: () => ReturnType<typeof request.agent>;
  /** Raw supertest without any headers (to prove the API refuses direct calls). */
  readonly raw: () => ReturnType<typeof request>;
  /** Unprefixed Redis client for assertions on keys/TTLs (closed by `close`). */
  readonly redis: () => Redis;
  readonly redisPrefix: string;
  /** Registered routes (Express router table), for auth sweeps. */
  readonly routes: () => readonly Route[];
  /** Inserts the docs/db.md dataset (demo password: Password123!). */
  readonly seed: () => Promise<void>;
  readonly close: () => Promise<void>;
};

export const createTestApp = async (
  options: { readonly extraModules?: readonly Type[] } = {},
): Promise<TestApp> => {
  const db = await createTestDb();
  // Env is read once when AppModule is first imported (ConfigModule.forRoot) → set it first.
  process.env.DATABASE_URL = db.url;
  const redisPrefix = `test:${randomUUID()}:`;
  process.env.REDIS_KEY_PREFIX = redisPrefix;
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
  const { PasswordService } = await import('../../src/modules/auth/password.service.js');
  let rawRedis: Redis | undefined;
  const redis = (): Redis => {
    rawRedis ??= new Redis(process.env.REDIS_URL ?? 'redis://localhost:6379');
    return rawRedis;
  };

  return {
    app,
    db,
    clock,
    api: () => request.agent(server).set('X-Internal-Token', INTERNAL_TOKEN),
    raw: () => request(server),
    redis,
    redisPrefix,
    routes: () => listRoutes(app),
    seed: async () => {
      const passwordHash = await app.get(PasswordService).hash('Password123!');
      await seed(db.db, { passwordHash, reset: false });
    },
    close: async () => {
      await app.close();
      await rawRedis?.quit();
      await db.drop();
    },
  };
};
