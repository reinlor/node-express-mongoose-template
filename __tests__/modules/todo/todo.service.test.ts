import { jest } from '@jest/globals';

type AsyncFunction = (...args: any[]) => Promise<any>;

const mockTodo = {
    create: jest.fn<AsyncFunction>(),
    find: jest.fn<AsyncFunction>(),
};

jest.unstable_mockModule('@/modules/todo/todo.model', () => ({
    Todo: mockTodo,
}));

const service = await import('../../../src/modules/todo/todo.service');

describe('todo service', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    it('creates a todo and returns the API success envelope', async () => {
        mockTodo.create.mockResolvedValue({
            title: 'Buy groceries',
            description: 'Pick up milk and bread',
        });

        await expect(service.createTodo({
            title: 'Buy groceries',
            description: 'Pick up milk and bread',
        })).resolves.toEqual({
            success: true,
            data: {
                title: 'Buy groceries',
                description: 'Pick up milk and bread',
            },
        });

        expect(mockTodo.create).toHaveBeenCalledWith({
            title: 'Buy groceries',
            description: 'Pick up milk and bread',
        });
    });

    it('propagates model errors when creating a todo', async () => {
        const error = new Error('database unavailable');
        mockTodo.create.mockRejectedValue(error);

        await expect(service.createTodo({
            title: 'Buy groceries',
            description: 'Pick up milk and bread',
        })).rejects.toBe(error);
    });

    it('returns all todos in the API success envelope', async () => {
        const todos = [{ _id: 'todo-id', title: 'Buy groceries' }];
        mockTodo.find.mockResolvedValue(todos);

        await expect(service.getAllTodo()).resolves.toEqual({
            success: true,
            data: todos,
        });
        expect(mockTodo.find).toHaveBeenCalledTimes(1);
    });

    it('propagates model errors when listing todos', async () => {
        const error = new Error('database unavailable');
        mockTodo.find.mockRejectedValue(error);

        await expect(service.getAllTodo()).rejects.toBe(error);
    });
});
