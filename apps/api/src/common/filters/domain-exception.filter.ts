import type { ErrorBody, ErrorCode } from '@fena/contracts';
import { ERROR_MESSAGES } from '@fena/contracts';
import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { isInvalidInputError, pgErrorSummary } from '../../infra/database/pg-errors.js';
import { DomainException } from '../exceptions/domain.exception.js';
import { ERROR_HTTP_STATUS } from '../errors/error-http-map.js';

/** Framework HTTP errors (404 route, body-parser 400/413, …) mapped onto our codes. */
const codeForHttpStatus = (status: number): ErrorCode => {
  if (status === 404) return 'ROUTE_NOT_FOUND';
  if (status === 401) return 'UNAUTHENTICATED';
  if (status === 429) return 'RATE_LIMITED';
  if (status >= 400 && status < 500) return 'VALIDATION_FAILED';
  return 'INTERNAL_ERROR';
};

/** Lockouts carry `retryAfterSeconds` in details → standard Retry-After header. */
const retryAfterOf = (exception: unknown): number | undefined => {
  if (!(exception instanceof DomainException)) return undefined;
  const details = exception.details;
  if (typeof details !== 'object' || details === null || !('retryAfterSeconds' in details))
    return undefined;
  const value = details.retryAfterSeconds;
  return typeof value === 'number' && value > 0 ? Math.ceil(value) : undefined;
};

/**
 * Every error leaves the API as `{ error: { code, message, details? }, requestId }`.
 * Unknown errors become 500 INTERNAL_ERROR; their stack is logged, never returned.
 */
@Catch()
export class DomainExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('Errors');

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const res = http.getResponse<Response>();
    const req = http.getRequest<Request & { id?: unknown }>();
    const requestId = typeof req.id === 'string' ? req.id : undefined;

    const { status, body } = this.toResponse(exception);
    const retryAfter = retryAfterOf(exception);
    if (retryAfter !== undefined) res.setHeader('Retry-After', String(retryAfter));
    if (status >= 500) {
      // Database errors: log SQLSTATE + message only — the driver error carries the SQL
      // text and bound parameters (customer data), which must not reach the logs.
      const pg = pgErrorSummary(exception);
      this.logger.error(
        pg === null
          ? { err: exception, requestId, path: req.originalUrl }
          : { ...pg, requestId, path: req.originalUrl },
        pg === null && exception instanceof Error ? exception.message : 'Database error',
      );
    }
    res.status(status).json({ ...body, ...(requestId === undefined ? {} : { requestId }) });
  }

  private toResponse(exception: unknown): { status: number; body: ErrorBody } {
    if (exception instanceof DomainException) {
      return {
        status: ERROR_HTTP_STATUS[exception.code],
        body: {
          error: {
            code: exception.code,
            message: exception.message,
            ...(exception.details === undefined ? {} : { details: exception.details }),
          },
        },
      };
    }
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const code = codeForHttpStatus(status);
      return { status, body: { error: { code, message: ERROR_MESSAGES[code] } } };
    }
    if (isInvalidInputError(exception)) {
      return {
        status: 400,
        body: { error: { code: 'VALIDATION_FAILED', message: ERROR_MESSAGES.VALIDATION_FAILED } },
      };
    }
    return {
      status: 500,
      body: { error: { code: 'INTERNAL_ERROR', message: ERROR_MESSAGES.INTERNAL_ERROR } },
    };
  }
}
