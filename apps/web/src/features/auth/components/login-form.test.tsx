// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { LoginForm } from './login-form';

vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }) }));

const server = setupServer(
  http.post('*/api/auth/login', () =>
    HttpResponse.json(
      { error: { code: 'TOO_MANY_ATTEMPTS', message: 'Too many' }, requestId: 'r' },
      { status: 429, headers: { 'Retry-After': '125' } },
    ),
  ),
);
beforeAll(() => {
  server.listen();
});
afterAll(() => {
  server.close();
});

describe('LoginForm', () => {
  it('shows the lockout with a countdown and disables sign-in [R-AUTH-3]', async () => {
    render(<LoginForm next={null} />);
    await userEvent.click(screen.getByRole('button', { name: /Alice Morgan/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByText('Too many attempts')).toBeInTheDocument();
    expect(screen.getByText(/Other devices are not affected/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Locked · 2:0[45]/ })).toBeDisabled();
  });
});
