'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { type LoginRequest, loginRequestSchema } from '@fena/contracts';
import { AlertCircle, Eye, EyeOff, Loader2, LogIn, TimerReset } from 'lucide-react';
import type { Route } from 'next';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { isApiError } from '@/shared/api/client';
import { formatClock, useCountdown } from '@/shared/hooks/use-countdown';
import { safeNextPath } from '@/shared/lib/auth-routing';
import { Alert, AlertDescription, AlertTitle } from '@/shared/ui/alert';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import { loginRequest } from '../api/auth';
import { type LoginErrorView, loginErrorCopy } from '../model/login-error';
import { DemoAccounts } from './demo-accounts';

type Failure = LoginErrorView & { readonly lockedUntil: number | null };

export const LoginForm = ({ next }: { readonly next: string | null }) => {
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const lockSeconds = useCountdown(failure?.lockedUntil ?? null);
  const form = useForm<LoginRequest>({
    resolver: zodResolver(loginRequestSchema),
    defaultValues: { email: '', password: '' },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setFailure(null);
    try {
      await loginRequest(values);
      // Validated same-site path (safeNextPath), so the typed-route cast is safe.
      router.replace(safeNextPath(next) as Route);
      router.refresh();
    } catch (error) {
      const code = isApiError(error) ? error.code : 'INTERNAL_ERROR';
      const retry = isApiError(error) ? error.retryAfterSeconds : null;
      setFailure({
        ...loginErrorCopy(code),
        lockedUntil: retry === null ? null : Date.now() + retry * 1000,
      });
    }
  });

  const locked = lockSeconds > 0;

  return (
    <div className="flex flex-col gap-6">
      <form
        onSubmit={(e) => {
          void onSubmit(e);
        }}
        noValidate
        className="flex flex-col gap-4"
        aria-describedby="login-status"
      >
        <div aria-live="polite" id="login-status">
          {failure !== null && (
            <Alert variant="destructive">
              {locked ? <TimerReset aria-hidden /> : <AlertCircle aria-hidden />}
              <AlertTitle>{failure.title}</AlertTitle>
              <AlertDescription>
                {failure.description}
                {locked && (
                  <span className="mt-1 block">
                    Try again in{' '}
                    <span className="font-mono tabular">{formatClock(lockSeconds)}</span>.
                  </span>
                )}
              </AlertDescription>
            </Alert>
          )}
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            aria-invalid={errors.email !== undefined}
            {...form.register('email')}
          />
          {errors.email !== undefined && (
            <p className="text-destructive-ink text-xs">Enter a valid email address.</p>
          )}
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="password">Password</Label>
          <div className="relative">
            <Input
              id="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              className="pr-10"
              aria-invalid={errors.password !== undefined}
              {...form.register('password')}
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="absolute top-1/2 right-1 size-8 -translate-y-1/2"
              onClick={() => {
                setShowPassword((v) => !v);
              }}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? <EyeOff /> : <Eye />}
            </Button>
          </div>
          {errors.password !== undefined && (
            <p className="text-destructive-ink text-xs">Enter your password.</p>
          )}
        </div>

        <Button type="submit" size="lg" disabled={isSubmitting || locked} className="mt-2">
          {isSubmitting ? <Loader2 className="animate-spin" /> : <LogIn />}
          {locked ? `Locked · ${formatClock(lockSeconds)}` : 'Sign in'}
        </Button>
      </form>

      <DemoAccounts
        onPick={(email, password) => {
          form.setValue('email', email, { shouldValidate: true });
          form.setValue('password', password, { shouldValidate: true });
        }}
      />
    </div>
  );
};
