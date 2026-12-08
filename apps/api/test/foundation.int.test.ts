import { Body, Controller, Get, Module, Post } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { DomainException } from '../src/common/exceptions/domain.exception.js';
import { Public } from '../src/modules/auth/auth.decorators.js';
import { createTestApp, type TestApp } from './support/test-app.js';

// Probe routes exercising the global pipe/filter exactly as real controllers will.
const probeSchema = z.object({ quantity: z.number().int().min(1), email: z.email() });

@Controller('probe')
@Public()
class ProbeController {
  @Post('validate')
  validate(@Body({ schema: probeSchema }) body: z.infer<typeof probeSchema>) {
    return { received: body };
  }

  @Get('domain-error')
  domainError() {
    throw new DomainException('ORDER_NOT_FOUND', { orderId: 'x' });
  }

  @Get('crash')
  crash() {
    throw new Error('secret internal detail at /app/src/file.ts:42');
  }
}

@Module({ controllers: [ProbeController] })
class ProbeModule {}

describe('API foundation', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp({ extraModules: [ProbeModule] });
  });
  afterAll(async () => {
    await t.close();
  });

  describe('health', () => {
    it('reports db and redis up without an internal token (container healthcheck)', async () => {
      const res = await t.raw().get('/v1/health');
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        status: 'ok',
        info: { db: { status: 'up' }, redis: { status: 'up' } },
      });
    });
  });

  describe('internal-only access (BFF trust boundary)', () => {
    it('rejects a call without X-Internal-Token with 401 UNAUTHENTICATED', async () => {
      const res = await t.raw().get('/v1/probe/domain-error');
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHENTICATED');
    });

    it('rejects a wrong token', async () => {
      const res = await t
        .raw()
        .get('/v1/probe/domain-error')
        .set('X-Internal-Token', 'not-the-token-at-all');
      expect(res.status).toBe(401);
    });

    it('rejects even unknown routes without the token (no route discovery)', async () => {
      const res = await t.raw().get('/v1/does-not-exist');
      expect(res.status).toBe(401);
    });
  });

  describe('error shape', () => {
    it('maps an unknown route to 404 ROUTE_NOT_FOUND with a requestId', async () => {
      const res = await t.api().get('/v1/does-not-exist');
      expect(res.status).toBe(404);
      expect(res.body).toEqual({
        error: { code: 'ROUTE_NOT_FOUND', message: 'Not found' },
        requestId: expect.any(String),
      });
    });

    it('maps a DomainException to its status, code and details', async () => {
      const res = await t.api().get('/v1/probe/domain-error');
      expect(res.status).toBe(404);
      expect(res.body.error).toEqual({
        code: 'ORDER_NOT_FOUND',
        message: 'Order not found',
        details: { orderId: 'x' },
      });
    });

    it('turns unexpected errors into 500 INTERNAL_ERROR without leaking internals', async () => {
      const res = await t.api().get('/v1/probe/crash');
      expect(res.status).toBe(500);
      expect(res.body.error).toEqual({ code: 'INTERNAL_ERROR', message: 'Something went wrong' });
      expect(JSON.stringify(res.body)).not.toContain('secret internal detail');
    });
  });

  describe('validation (zod via Standard Schema)', () => {
    it('returns 400 VALIDATION_FAILED with per-field issues', async () => {
      const res = await t.api().post('/v1/probe/validate').send({ quantity: 0, email: 'nope' });
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_FAILED');
      expect(res.body.error.details.issues.map((i: { path: string }) => i.path).sort()).toEqual([
        'email',
        'quantity',
      ]);
    });

    it('passes the parsed body to the handler', async () => {
      const res = await t.api().post('/v1/probe/validate').send({ quantity: 2, email: 'a@b.co' });
      expect(res.status).toBe(201);
      expect(res.body).toEqual({ received: { quantity: 2, email: 'a@b.co' } });
    });

    it('maps malformed JSON to 400 VALIDATION_FAILED', async () => {
      const res = await t
        .api()
        .post('/v1/probe/validate')
        .set('Content-Type', 'application/json')
        .send('{"quantity":');
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_FAILED');
    });

    it('rejects bodies over 64 kB', async () => {
      const res = await t
        .api()
        .post('/v1/probe/validate')
        .send({ email: 'a@b.co', quantity: 1, pad: 'x'.repeat(70_000) });
      expect(res.status).toBe(413);
      expect(res.body.error.code).toBe('VALIDATION_FAILED');
    });
  });

  describe('request ids', () => {
    it('echoes a well-formed X-Request-Id from nginx', async () => {
      const res = await t.api().get('/v1/does-not-exist').set('X-Request-Id', 'abc-123');
      expect(res.headers['x-request-id']).toBe('abc-123');
      expect(res.body.requestId).toBe('abc-123');
    });

    it('replaces a malformed one', async () => {
      const res = await t.api().get('/v1/does-not-exist').set('X-Request-Id', 'bad id <script>');
      expect(res.headers['x-request-id']).not.toBe('bad id <script>');
    });
  });

  describe('security headers', () => {
    it('sets helmet headers and hides the framework', async () => {
      const res = await t.raw().get('/v1/health');
      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(res.headers['x-powered-by']).toBeUndefined();
    });
  });
});
