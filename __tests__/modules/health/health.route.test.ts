import express from 'express';
import request from 'supertest';
import { jest } from '@jest/globals';

const mockIsDbConnected = jest.fn<() => boolean>();
const mockIsRedisConnected = jest.fn<() => Promise<boolean>>();

jest.unstable_mockModule('@/config/db', () => ({
    isDbConnected: mockIsDbConnected,
}));
jest.unstable_mockModule('@/config/redis', () => ({
    isRedisConnected: mockIsRedisConnected,
}));

const [{ default: healthRoute }, { errorHandler }] = await Promise.all([
    import('../../../src/modules/health/health.route'),
    import('../../../src/shared/middleware/errorHandler'),
]);

const app = express();
app.use('/health', healthRoute);
app.use(errorHandler);

describe('health readiness route', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockIsDbConnected.mockReturnValue(true);
        mockIsRedisConnected.mockResolvedValue(true);
    });

    it('returns the healthy readiness payload when both dependencies are available', async () => {
        const response = await request(app).get('/health');

        expect(response.status).toBe(200);
        expect(response.body).toMatchObject({
            success: true,
            data: {
                status: 'healthy',
                isDbConnected: true,
                isRedisConnected: true,
            },
        });
        expect(response.body.data.uptime).toEqual(expect.any(Number));
        expect(Number.isNaN(Date.parse(response.body.data.timestamp))).toBe(false);
    });

    it.each([
        ['database', false, true],
        ['Redis', true, false],
    ])('returns service unavailable when the %s dependency is unhealthy', async (_dependency, dbReady, redisReady) => {
        mockIsDbConnected.mockReturnValue(dbReady);
        mockIsRedisConnected.mockResolvedValue(redisReady);

        const response = await request(app).get('/health');

        expect(response.status).toBe(503);
        expect(response.body).toEqual({
            success: false,
            error: {
                code: 'SERVICE_UNAVAILABLE',
                message: 'Service Unavailable',
            },
        });
    });
});
