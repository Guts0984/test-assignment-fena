import { StandardSchemaValidationPipe } from '@nestjs/common';
import { DomainException } from '../exceptions/domain.exception.js';

type Issue = { readonly message: string; readonly path?: readonly unknown[] | undefined };

const pathOf = (issue: Issue): string =>
  (issue.path ?? [])
    .map((segment) =>
      typeof segment === 'object' && segment !== null && 'key' in segment
        ? String(segment.key)
        : String(segment),
    )
    .join('.');

/**
 * Nest 12 Standard Schema validation (zod schemas from @fena/contracts via
 * `@Body({ schema })`), failing with our VALIDATION_FAILED shape + field issues.
 */
export const createValidationPipe = (): StandardSchemaValidationPipe =>
  new StandardSchemaValidationPipe({
    transform: true,
    exceptionFactory: (issues) =>
      new DomainException('VALIDATION_FAILED', {
        issues: issues.map((issue) => ({ path: pathOf(issue), message: issue.message })),
      }),
  });
