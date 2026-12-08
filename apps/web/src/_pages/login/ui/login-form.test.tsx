import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { server } from '@test/setup';
import { LoginForm } from './login-form';

describe('LoginForm', () => {
  it('shows the lockout with a countdown and disables sign-in [R-AUTH-3]', async () => {
    server.use(
      http.post('*/api/auth/login', () =>
        HttpResponse.json(
          { error: { code: 'TOO_MANY_ATTEMPTS', message: 'Too many' }, requestId: 'r' },
          { status: 429, headers: { 'Retry-After': '125' } },
        ),
      ),
    );
    render(<LoginForm next={null} />);
    await userEvent.click(screen.getByRole('button', { name: /Alice Morgan/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByText('Too many attempts')).toBeInTheDocument();
    expect(screen.getByText(/Other devices are not affected/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Locked · 2:0[45]/ })).toBeDisabled();
  });
});
