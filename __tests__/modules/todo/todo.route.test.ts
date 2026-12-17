import express from 'express';
import request from 'supertest';
import { jest } from '@jest/globals';
import { AppError } from '../../../src/shared/middleware/errorHandler';

type AsyncFunction = (...args: any[]) => Promise<any>;

const mockCreateTodo = jest.fn<AsyncFunction>();
const mockGetAllTodo = jest.fn<AsyncFunction>();
const mockInvalidateCache = jest.fn<AsyncFunction>();

jest.unstable_mockModule('@/modules/todo/todo.service', () => ({
    createTodo: mockCreateTodo,
    getAllTodo: mockGetAllTodo,
}));
jest.unstable_mockModule('@/shared/middleware/cache', () => ({
    invalidateCache: mockInvalidateCache,
}));

const [{ default: todoRoutes }, { errorHandler }] = await Promise.all([
    import('../../../src/modules/todo/todo.route'),
    import('../../../src/shared/middleware/errorHandler'),
]);

const app = express();
app.use(express.json());
app.use('/todo', todoRoutes);
app.use((_req, _res, next) => next(new AppError('Route not found', 404)));
app.use(errorHandler);

describe('todo routes and controller', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockCreateTodo.mockResolvedValue({
            success: true,
            data: { title: 'Buy groceries', description: 'Pick up milk and bread' },
        });
        mockGetAllTodo.mockResolvedValue({
            success: true,
            data: [{ title: 'Buy groceries', description: 'Pick up milk and bread' }],
        });
        mockInvalidateCache.mockResolvedValue(undefined);
    });

    it('creates a todo and invalidates the todo cache', async () => {
        const response = await request(app)
            .post('/todo/create')
            .send({ title: 'Buy groceries', description: 'Pick up milk and bread' });

        expect(response.status).toBe(201);
        expect(response.body).toEqual({
            success: true,
            data: { title: 'Buy groceries', description: 'Pick up milk and bread' },
        });
        expect(mockCreateTodo).toHaveBeenCalledWith({
            title: 'Buy groceries',
            description: 'Pick up milk and bread',
        });
        expect(mockInvalidateCache).toHaveBeenCalledWith('todo:*');
    });

    it('returns a validation error without calling the service for invalid input', async () => {
        const response = await request(app)
            .post('/todo/create')
            .send({ title: 'x', description: 'y' });

        expect(response.status).toBe(400);
        expect(response.body).toEqual({
            success: false,
            error: { code: 'BAD_REQUEST', message: 'Validation Failed' },
        });
        expect(mockCreateTodo).not.toHaveBeenCalled();
    });

    it('returns the service success envelope when listing todos', async () => {
        const response = await request(app).get('/todo/getAll');

        expect(response.status).toBe(200);
        expect(response.body).toEqual({
            success: true,
            data: [{ title: 'Buy groceries', description: 'Pick up milk and bread' }],
        });
    });

    it('returns a 404 envelope for an unmatched todo route', async () => {
        const response = await request(app).get('/todo/missing');

        expect(response.status).toBe(404);
        expect(response.body).toEqual({
            success: false,
            error: { code: 'NOT_FOUND', message: 'Route not found' },
        });
    });

    it('forwards service failures to the error handler', async () => {
        mockGetAllTodo.mockRejectedValue(new Error('database unavailable'));

        const response = await request(app).get('/todo/getAll');

        expect(response.status).toBe(500);
        expect(response.body.success).toBe(false);
        expect(response.body.error.code).toBe('INTERNAL_ERROR');
    });
});
