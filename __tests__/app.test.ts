import { jest } from '@jest/globals';
import request from 'supertest';

const passThrough = (_req: unknown, _res: unknown, next: (error?: unknown) => void) => next();
jest.unstable_mockModule('@/shared/middleware/rateLimit', () => ({
    apiRateLimiter: passThrough,
    loginRateLimiter: passThrough,
    registerRateLimiter: passThrough,
    authRateLimiter: passThrough,
}));

const { default: app } = await import('../src/app');

describe('app HTTP contracts', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    it('mounts API routes under /api', async () => {
        const response = await request(app)
            .post('/api/auth/create')
            .send({});

        expect(response.status).toBe(400);
        expect(response.body).toEqual({
            success: false,
            error: {
                code: 'BAD_REQUEST',
                message: 'Validation Failed',
            },
        });
    });

    it('returns the standard JSON error envelope for unknown routes', async () => {
        const response = await request(app).get('/api/not-a-route');

        expect(response.status).toBe(404);
        expect(response.body).toEqual({
            success: false,
            error: {
                code: 'NOT_FOUND',
                message: 'Route GET /api/not-a-route not found',
            },
        });
    });

    it('returns the standard JSON error envelope for unexpected errors', async () => {
        const response = await request(app)
            .post('/api/auth/create')
            .set('Content-Type', 'application/json')
            .send('{"invalid":');

        expect(response.status).toBe(500);
        expect(response.body.success).toBe(false);
        expect(response.body.error.code).toBe('INTERNAL_ERROR');
        expect(typeof response.body.error.message).toBe('string');
    });

    it('enforces authentication on the mounted todo routes', async () => {
        const response = await request(app).get('/api/todo/getAll');

        expect(response.status).toBe(401);
        expect(response.body).toEqual({
            success: false,
            error: {
                code: 'UNAUTHORIZED',
                message: 'Token not found',
            },
        });
    });

    it('requires authentication on the current-account route', async () => {
        const response = await request(app).get('/api/auth/me');

        expect(response.status).toBe(401);
        expect(response.body).toEqual({
            success: false,
            error: {
                code: 'UNAUTHORIZED',
                message: 'Token not found',
            },
        });
    });
});
