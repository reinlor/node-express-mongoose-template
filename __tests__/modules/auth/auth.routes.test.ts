import cookieParser from 'cookie-parser';
import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { jest } from '@jest/globals';
import { AppError } from '../../../src/shared/middleware/errorHandler';

type AsyncFunction = (...args: any[]) => Promise<any>;

const mockCreateUser = jest.fn<AsyncFunction>();
const mockLoginUser = jest.fn<AsyncFunction>();
const mockGenerateToken = jest.fn();
const mockFindMyself = jest.fn<AsyncFunction>();

jest.unstable_mockModule('@/modules/auth/auth.service', () => ({
    createUser: mockCreateUser,
    loginUser: mockLoginUser,
    generateToken: mockGenerateToken,
    findMyself: mockFindMyself,
}));
const passThrough = (_req: unknown, _res: unknown, next: (error?: unknown) => void) => next();
jest.unstable_mockModule('@/shared/middleware/rateLimit', () => ({
    apiRateLimiter: passThrough,
    loginRateLimiter: passThrough,
    registerRateLimiter: passThrough,
    authRateLimiter: passThrough,
}));

const [{ default: authRoutes }, { errorHandler }, { getMe }] = await Promise.all([
    import('../../../src/modules/auth/auth.routes'),
    import('../../../src/shared/middleware/errorHandler'),
    import('../../../src/modules/auth/auth.controller'),
]);

const app = express();
app.use(express.json());
app.use(cookieParser());
app.use('/auth', authRoutes);
app.use(errorHandler);

const getMeWithoutAuthenticationApp = express();
getMeWithoutAuthenticationApp.get('/me', getMe);
getMeWithoutAuthenticationApp.use(errorHandler);

describe('auth routes', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockCreateUser.mockResolvedValue({
            id: 'user-id',
            email: 'person@example.com',
            createdAt: new Date('2025-01-02T03:04:05.000Z'),
        });
        mockLoginUser.mockResolvedValue({
            id: 'user-id',
            email: 'person@example.com',
        });
        mockGenerateToken.mockReturnValue('signed-token');
        mockFindMyself.mockResolvedValue({
            id: 'user-id',
            email: 'person@example.com',
        });
    });

    it('creates an account and returns the success envelope', async () => {
        mockCreateUser.mockResolvedValue({
            id: 'user-id',
            email: 'person@example.com',
            createdAt: new Date('2025-01-02T03:04:05.000Z'),
            password: 'hashed-password',
            __v: 0,
        });

        const response = await request(app)
            .post('/auth/create')
            .send({ email: 'person@example.com', password: 'Password123' });

        expect(response.status).toBe(201);
        expect(response.body).toEqual({
            success: true,
            data: {
                id: 'user-id',
                email: 'person@example.com',
                createdAt: '2025-01-02T03:04:05.000Z',
            },
        });
        expect(response.body.data).not.toHaveProperty('password');
        expect(response.body.data).not.toHaveProperty('__v');
        expect(mockCreateUser).toHaveBeenCalledWith({
            email: 'person@example.com',
            password: 'Password123',
        });
    });

    it('returns a validation error for invalid registration input', async () => {
        const response = await request(app)
            .post('/auth/create')
            .send({ email: 'invalid', password: 'short' });

        expect(response.status).toBe(400);
        expect(response.body).toEqual({
            success: false,
            error: { code: 'BAD_REQUEST', message: 'Validation Failed' },
        });
        expect(mockCreateUser).not.toHaveBeenCalled();
    });

    it('logs in and sets an HTTP-only auth cookie', async () => {
        const response = await request(app)
            .post('/auth/login')
            .send({ email: 'person@example.com', password: 'Password123' });

        expect(response.status).toBe(200);
        expect(response.body).toEqual({
            success: true,
            data: { id: 'user-id', email: 'person@example.com' },
        });
        expect(response.headers['set-cookie'][0]).toContain('token=signed-token');
        expect(response.headers['set-cookie'][0].toLowerCase()).toContain('httponly');
    });

    it('formats authentication service errors using the API envelope', async () => {
        mockLoginUser.mockRejectedValue(new AppError('Invalid email or password', 401));

        const response = await request(app)
            .post('/auth/login')
            .send({ email: 'person@example.com', password: 'Password123' });

        expect(response.status).toBe(401);
        expect(response.body).toEqual({
            success: false,
            error: { code: 'UNAUTHORIZED', message: 'Invalid email or password' },
        });
    });

    it('requires a valid auth cookie for the current-account route', async () => {
        const response = await request(app).get('/auth/me');

        expect(response.status).toBe(401);
        expect(response.body.error).toMatchObject({
            code: 'UNAUTHORIZED',
            message: 'Token not found',
        });
        expect(mockFindMyself).not.toHaveBeenCalled();
    });

    it('returns unauthorized when getMe is called without an authenticated user', async () => {
        const response = await request(getMeWithoutAuthenticationApp).get('/me');

        expect(response.status).toBe(401);
        expect(response.body.error).toMatchObject({
            code: 'UNAUTHORIZED',
            message: 'Token not found',
        });
        expect(mockFindMyself).not.toHaveBeenCalled();
    });

    it('returns the current account for a valid cookie', async () => {
        const token = jwt.sign({ id: 'user-id' }, process.env.JWT_SECRET!);
        const response = await request(app)
            .get('/auth/me')
            .set('Cookie', `token=${token}`);

        expect(response.status).toBe(200);
        expect(response.body).toEqual({
            success: true,
            data: { id: 'user-id', email: 'person@example.com' },
        });
        expect(mockFindMyself).toHaveBeenCalledWith('user-id');
    });

    it('clears the auth cookie when logging out', async () => {
        const token = jwt.sign({ id: 'user-id' }, process.env.JWT_SECRET!);
        const response = await request(app)
            .post('/auth/logout')
            .set('Cookie', `token=${token}`);

        expect(response.status).toBe(200);
        expect(response.body).toEqual({ success: true });
        expect(response.headers['set-cookie'][0]).toContain('Expires=Thu, 01 Jan 1970');
    });
});
