import 'server-only';
import {
  type LoginRequest,
  type MeResponse,
  meResponseSchema,
  type SessionResponse,
  sessionResponseSchema,
} from '@fena/contracts';
import type { Result } from '@fena/domain';
import { z } from 'zod';
import type { BffContext } from '@/shared/bff/context';
import { callOrdersApi, type UpstreamError } from '@/shared/bff/orders-api';

export const login = (
  ctx: BffContext,
  body: LoginRequest,
): Promise<Result<SessionResponse, UpstreamError>> =>
  callOrdersApi(ctx, {
    method: 'POST',
    path: '/auth/sessions',
    body,
    schema: sessionResponseSchema,
  });

export const logout = (ctx: BffContext): Promise<Result<undefined, UpstreamError>> =>
  callOrdersApi(ctx, { method: 'DELETE', path: '/auth/sessions/current', schema: z.undefined() });

export const getMe = (ctx: BffContext): Promise<Result<MeResponse, UpstreamError>> =>
  callOrdersApi(ctx, { method: 'GET', path: '/auth/me', schema: meResponseSchema });
