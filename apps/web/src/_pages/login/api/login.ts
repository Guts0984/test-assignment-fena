import { customerViewSchema, type LoginRequest } from '@fena/api-schema';
import { z } from 'zod';
import { apiFetch } from '@/shared/api';

const loginResponseSchema = z.object({ customer: customerViewSchema });

export const loginRequest = (body: LoginRequest) =>
  apiFetch('/api/auth/login', { method: 'POST', body, schema: loginResponseSchema });
