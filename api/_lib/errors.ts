import { ZodError } from 'zod';
import type { Context } from 'hono';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;

  constructor(message: string, statusCode = 400, code = 'BAD_REQUEST') {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Authentication required.') {
    super(message, 401, 'UNAUTHORIZED');
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'You do not have permission to perform this action.') {
    super(message, 403, 'FORBIDDEN');
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Record not found.') {
    super(message, 404, 'NOT_FOUND');
  }
}

export class ConflictError extends AppError {
  constructor(message: string, code = 'CONFLICT') {
    super(message, 409, code);
  }
}

export function handleError(err: unknown, c: Context) {
  if (err instanceof AppError) {
    return c.json({ message: err.message, code: err.code }, err.statusCode as 400);
  }
  if (err instanceof ZodError) {
    const first = err.errors[0];
    const msg = first ? `${first.path.join('.') || 'input'}: ${first.message}` : 'Validation failed.';
    return c.json({ message: msg, code: 'VALIDATION_ERROR', errors: err.errors }, 400);
  }
  console.error('[FinTrack API Error]', err);
  return c.json({ message: 'An unexpected server error occurred.', code: 'INTERNAL_ERROR' }, 500);
}
