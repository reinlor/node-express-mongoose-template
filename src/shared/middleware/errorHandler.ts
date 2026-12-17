import { Request, Response, NextFunction, ErrorRequestHandler } from 'express';
import { logger, sanitizedError } from '@/shared/utils/index.js';
import { ApiErrorResponse, ErrorCode } from '@/shared/types/apiResponse';
import { env } from '@/config/env';

const errLog = logger.child({ module: 'Error' });

const STATUS_TO_ERROR_CODE: Record<number, ErrorCode> = {
    400: 'BAD_REQUEST',
    401: 'UNAUTHORIZED',
    403: 'FORBIDDEN',
    404: 'NOT_FOUND',
    409: 'CONFLICT',
    422: 'UNPROCESSABLE',
    429: 'TOO_MANY_REQUESTS',
    500: 'INTERNAL_ERROR',
    502: 'BAD_GATEWAY',
    503: 'SERVICE_UNAVAILABLE',
    504: 'GATEWAY_TIMEOUT',
};

export class AppError extends Error {
    public readonly statusCode: number;
    public readonly code: ErrorCode;
    public readonly isOperational: boolean;

    constructor(
        message: string,
        statusCode = 500,
        isOperational = true,
        code?: ErrorCode
    ) {
        super(message);
        this.statusCode = statusCode;
        this.isOperational = isOperational;
        this.code = code ?? STATUS_TO_ERROR_CODE[statusCode] ?? 'INTERNAL_ERROR';
        Object.setPrototypeOf(this, new.target.prototype);
        Error.captureStackTrace(this);
    }
}

export const errorHandler: ErrorRequestHandler = (
    err: Error | AppError,
    req: Request,
    res: Response,
    next: NextFunction
): void => {
    if (res.headersSent) {
        return next(err);
    }

    const isAppError = err instanceof AppError;
    const statusCode = isAppError ? err.statusCode : 500;
    const code: ErrorCode = isAppError
        ? err.code
        : STATUS_TO_ERROR_CODE[statusCode] ?? 'INTERNAL_ERROR';
    const message =
        isAppError || env.NODE_ENV !== 'production'
            ? err.message
            : 'Internal Server Error';

    errLog.error({ err: sanitizedError(err) }, `${req.method} ${req.path}`);

    const payload: ApiErrorResponse = {
        success: false,
        error: {
            code,
            message,
        },
    };

    res.status(statusCode).json(payload);
};
