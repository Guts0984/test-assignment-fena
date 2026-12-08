import { z } from 'zod';
import { apiFetch } from '@/shared/api';

export const signOutRequest = () =>
  apiFetch('/api/auth/logout', { method: 'POST', schema: z.undefined() });
