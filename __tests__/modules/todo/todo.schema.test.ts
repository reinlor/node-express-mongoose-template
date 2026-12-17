import { todoSchema } from '../../../src/modules/todo/todo.schema';

describe('todoSchema', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    it('accepts a valid todo payload', () => {
        expect(todoSchema.safeParse({
            title: 'Buy groceries',
            description: 'Pick up milk and bread',
        }).success).toBe(true);
    });

    it('rejects missing fields and strings shorter than the minimum', () => {
        const result = todoSchema.safeParse({
            title: 'Go',
            description: '',
        });

        expect(result.success).toBe(false);
        if (!result.success) {
            expect(result.error.issues.map(({ path }) => path[0])).toEqual([
                'title',
                'description',
            ]);
        }
    });

    it('rejects values exceeding either field limit', () => {
        const result = todoSchema.safeParse({
            title: 't'.repeat(151),
            description: 'd'.repeat(251),
        });

        expect(result.success).toBe(false);
    });
});
