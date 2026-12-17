import { jest } from '@jest/globals';

type LimiterOptions = {
    prefix: string;
    windowMs: number;
    max: number;
    message?: string;
    skipSuccessfulRequests?: boolean;
};

type RateLimitOptions = {
    handler: (req: any, res: any, next: (error?: unknown) => void) => void;
};

const mockRateLimit = jest.fn((options: RateLimitOptions) => {
    mockRateLimitOptions = options;
    return (_req: unknown, _res: unknown, next: (error?: unknown) => void) => next();
});
let mockRateLimitOptions: RateLimitOptions;
const mockSendCommand = jest.fn();

jest.unstable_mockModule('express-rate-limit', () => ({
    default: mockRateLimit,
}));
jest.unstable_mockModule('rate-limit-redis', () => ({
    RedisStore: class {
        constructor(_options: unknown) {}
    },
}));
jest.unstable_mockModule('@/config/redis.js', () => ({
    redisClient: { sendCommand: mockSendCommand },
}));

const { createRateLimiter } = await import('../../../src/shared/middleware/rateLimit');

describe('rate-limit middleware', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    it('forwards a 429 AppError when the configured limit is exceeded', () => {
        createRateLimiter({
            prefix: 'test',
            windowMs: 1_000,
            max: 1,
            message: 'Request limit reached',
        });
        const next = jest.fn();

        mockRateLimitOptions.handler(
            { ip: '127.0.0.1', originalUrl: '/test' },
            {},
            next,
        );

        expect(next).toHaveBeenCalledWith(expect.objectContaining({
            message: 'Request limit reached',
            statusCode: 429,
            code: 'TOO_MANY_REQUESTS',
        }));
    });

    it('uses the supplied Redis-backed limiter configuration', () => {
        createRateLimiter({
            prefix: 'login',
            windowMs: 60_000,
            max: 5,
            skipSuccessfulRequests: true,
        });

        expect(mockRateLimit).toHaveBeenCalledWith(expect.objectContaining({
            windowMs: 60_000,
            max: 5,
            skipSuccessfulRequests: true,
            standardHeaders: 'draft-7',
            legacyHeaders: false,
            passOnStoreError: true,
        }));
    });
});
