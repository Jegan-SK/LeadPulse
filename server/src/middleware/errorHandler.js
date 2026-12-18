import { AppError } from '../utils/AppError.js';
import { logger } from '../utils/logger.js';

export function notFoundHandler(_req, res) {
  res.status(404).json({
    error: {
      code: 'NOT_FOUND',
      message: 'The requested endpoint was not found.',
    },
  });
}

export function errorHandler(err, req, res, _next) {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        ...(err.details ? { details: err.details } : {}),
      },
    });
  }

  if (err && (err.type === 'entity.parse.failed' || (err instanceof SyntaxError && err.status === 400))) {
    return res.status(400).json({
      error: {
        code: 'INVALID_JSON',
        message: 'Malformed JSON request body.',
      },
    });
  }

  // PostgreSQL error codes
  if (err && err.code === '23505') {
    return res.status(409).json({
      error: {
        code: 'CONFLICT',
        message: 'A record with these unique details already exists.',
      },
    });
  }
  if (err && (err.code === '22P02' || err.code === '23514')) {
    return res.status(400).json({
      error: {
        code: 'INVALID_INPUT',
        message: 'One or more provided values are invalid.',
      },
    });
  }
  if (err && err.code === '23503') {
    return res.status(404).json({
      error: {
        code: 'RELATED_NOT_FOUND',
        message: 'Referenced record was not found.',
      },
    });
  }

  logger.error('Unhandled server error', {
    path: req.originalUrl,
    method: req.method,
    errorName: err?.name,
    errorMessage: err?.message,
  });

  return res.status(500).json({
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: 'An unexpected error occurred. Please try again.',
    },
  });
}
