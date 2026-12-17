import cookieParser from 'cookie-parser';
import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { jest } from '@jest/globals';
import authentication from '../../../src/shared/middleware/auth';
import { errorHandler } from '../../../src/shared/middleware/errorHandler';

const app = express();
app.use(cookieParser());
app.get('/protected', authentication, (req, res) => {
    res.json({ success: true, data: { id: req.user?.id } });
});
app.use(errorHandler);

describe('authentication middleware', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    it('rejects requests without a token', async () => {
        const response = await request(app).get('/protected');

        expect(response.status).toBe(401);
        expect(response.body).toEqual({
            success: false,
            error: { code: 'UNAUTHORIZED', message: 'Token not found' },
        });
    });

    it('rejects invalid tokens', async () => {
        const response = await request(app)
            .get('/protected')
            .set('Cookie', 'token=not-a-jwt');

        expect(response.status).toBe(403);
        expect(response.body.error).toMatchObject({
            code: 'FORBIDDEN',
            message: 'Invalid Token',
        });
    });

    it('forwards expired-token errors through Express', async () => {
        const token = jwt.sign(
            { id: 'user-id' },
            process.env.JWT_SECRET!,
            { expiresIn: -1 },
        );
        const response = await request(app)
            .get('/protected')
            .set('Cookie', `token=${token}`);

        expect(response.status).toBe(403);
        expect(response.body.error).toMatchObject({
            code: 'FORBIDDEN',
            message: 'Token expired',
        });
    });

    it('attaches the verified user payload to the request', async () => {
        const token = jwt.sign(
            { id: 'user-id' },
            process.env.JWT_SECRET!,
            { expiresIn: '1h' },
        );
        const response = await request(app)
            .get('/protected')
            .set('Cookie', `token=${token}`);

        expect(response.status).toBe(200);
        expect(response.body).toEqual({
            success: true,
            data: { id: 'user-id' },
        });
    });
});
