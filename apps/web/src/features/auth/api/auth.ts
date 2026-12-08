import { customerSchema, type LoginRequest } from '@fena/contracts';
import { z } from 'zod';
import { apiFetch } from '@/shared/api/client';

const loginResponseSchema = z.object({ customer: customerSchema });

export const loginRequest = (body: LoginRequest) =>
  apiFetch('/api/auth/login', { method: 'POST', body, schema: loginResponseSchema });

export const logoutRequest = () =>
  apiFetch('/api/auth/logout', { method: 'POST', schema: z.undefined() });
