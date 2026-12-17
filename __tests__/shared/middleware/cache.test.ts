import express from 'express';
import request from 'supertest';
import { jest } from '@jest/globals';

type AsyncFunction = (...args: any[]) => Promise<any>;

const mockRedisClient = {
    isReady: true,
    get: jest.fn<AsyncFunction>(),
    set: jest.fn<AsyncFunction>(),
    scanIterator: jest.fn(),
    del: jest.fn<AsyncFunction>(),
};
const mockLogger = {
    child: jest.fn(),
    warn: jest.fn(),
};
mockLogger.child.mockReturnValue(mockLogger);

jest.unstable_mockModule('@/config/redis.js', () => ({
    redisClient: mockRedisClient,
}));
jest.unstable_mockModule('@/shared/utils/index.js', () => ({
    logger: mockLogger,
    sanitizedError: jest.fn(() => ({ message: 'sanitized' })),
}));

const { cacheResponse, invalidateCache } = await import('../../../src/shared/middleware/cache');

describe('cache middleware', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockRedisClient.isReady = true;
        mockRedisClient.get.mockResolvedValue(null);
        mockRedisClient.set.mockResolvedValue('OK');
        mockRedisClient.del.mockResolvedValue(1);
    });

    it('returns cached JSON with an X-Cache HIT header', async () => {
        mockRedisClient.get.mockResolvedValue('{"success":true,"data":["cached"]}');
        const app = express();
        app.get('/items', cacheResponse({ prefix: 'items', ttlSeconds: 60 }), (_req, res) => {
            res.json({ success: true, data: ['fresh'] });
        });

        const response = await request(app).get('/items');

        expect(response.status).toBe(200);
        expect(response.headers['x-cache']).toBe('HIT');
        expect(response.body.data).toEqual(['cached']);
        expect(mockRedisClient.get).toHaveBeenCalledWith('cache:items:/items');
    });

    it('falls back to the handler when cached JSON is corrupt', async () => {
        mockRedisClient.get.mockResolvedValue('{corrupt');
        const app = express();
        app.get('/items', cacheResponse({ prefix: 'items', ttlSeconds: 60 }), (_req, res) => {
            res.json({ success: true, data: ['fresh'] });
        });

        const response = await request(app).get('/items');

        expect(response.status).toBe(200);
        expect(response.body).toEqual({ success: true, data: ['fresh'] });
        expect(response.headers['x-cache']).toBeUndefined();
        expect(mockLogger.warn).toHaveBeenCalledWith(
            expect.objectContaining({ cacheKey: 'cache:items:/items' }),
            'Redis cache read failed',
        );
    });

    it('caches successful GET responses and marks them as misses', async () => {
        const app = express();
        app.get('/items', cacheResponse({ prefix: 'items', ttlSeconds: 60 }), (_req, res) => {
            res.json({ success: true, data: ['fresh'] });
        });

        const response = await request(app).get('/items');

        expect(response.status).toBe(200);
        expect(response.headers['x-cache']).toBe('MISS');
        expect(mockRedisClient.set).toHaveBeenCalledWith(
            'cache:items:/items',
            '{"success":true,"data":["fresh"]}',
            { EX: 60 },
        );
    });

    it.each([
        [400, { success: false, error: 'bad request' }],
        [500, { success: false, error: 'server error' }],
        [200, { success: false, error: 'application error' }],
    ])('does not cache error responses with status %i', async (statusCode, body) => {
        const app = express();
        app.get('/items', cacheResponse({ prefix: 'items', ttlSeconds: 60 }), (_req, res) => {
            res.status(statusCode).json(body);
        });

        const response = await request(app).get('/items');

        expect(response.status).toBe(statusCode);
        expect(response.body).toEqual(body);
        expect(mockRedisClient.set).not.toHaveBeenCalled();
    });

    it('passes through when Redis is not ready', async () => {
        mockRedisClient.isReady = false;
        const app = express();
        app.get('/items', cacheResponse({ prefix: 'items', ttlSeconds: 60 }), (_req, res) => {
            res.json({ success: true });
        });

        const response = await request(app).get('/items');

        expect(response.status).toBe(200);
        expect(response.headers['x-cache']).toBeUndefined();
        expect(mockRedisClient.get).not.toHaveBeenCalled();
    });

    it('invalidates all keys matching the cache pattern', async () => {
        mockRedisClient.scanIterator.mockImplementation(async function* () {
            yield 'cache:todo:one';
            yield ['cache:todo:two', 'cache:todo:three'];
        });

        await invalidateCache('todo:*');

        expect(mockRedisClient.del).toHaveBeenCalledWith([
            'cache:todo:one',
            'cache:todo:two',
            'cache:todo:three',
        ]);
    });
});
