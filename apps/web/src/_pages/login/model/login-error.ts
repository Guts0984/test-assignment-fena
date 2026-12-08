import type { ErrorCode } from '@fena/api-schema';

export type LoginErrorView = { readonly title: string; readonly description: string };

/** Friendly copy for login failures (codes come from the Orders API via the BFF). */
export const loginErrorCopy = (code: ErrorCode): LoginErrorView => {
  switch (code) {
    case 'INVALID_CREDENTIALS':
      return { title: 'Email or password is incorrect', description: 'Check them and try again.' };
    case 'TOO_MANY_ATTEMPTS':
      return {
        title: 'Too many attempts',
        description: 'Too many attempts from this device. Other devices are not affected.',
      };
    case 'RATE_LIMITED':
      return {
        title: 'Slow down a little',
        description: 'Please wait a moment before trying again.',
      };
    case 'VALIDATION_FAILED':
      return { title: 'Check your details', description: 'Enter a valid email and your password.' };
    case 'UPSTREAM_UNAVAILABLE':
      return { title: 'The shop is unavailable', description: 'Please try again in a minute.' };
    default:
      return { title: 'Sign-in failed', description: 'Something went wrong. Please try again.' };
  }
};
