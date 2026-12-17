import { jest } from '@jest/globals';
import jwt from 'jsonwebtoken';

type AsyncFunction<TResult = unknown> = (...args: any[]) => Promise<TResult>;

const mockHash = jest.fn<AsyncFunction<string>>();
const mockVerify = jest.fn<AsyncFunction<boolean>>();
const mockAuth = {
    exists: jest.fn<AsyncFunction>(),
    create: jest.fn<AsyncFunction>(),
    findOne: jest.fn<(...args: any[]) => any>(),
    findById: jest.fn<(...args: any[]) => any>(),
};

jest.unstable_mockModule('argon2', () => ({
    default: {
        argon2id: 2,
        hash: mockHash,
        verify: mockVerify,
    },
}));
jest.unstable_mockModule('@/modules/auth/auth.model', () => ({
    Auth: mockAuth,
}));

const service = await import('../../../src/modules/auth/auth.service');

describe('auth service', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockHash.mockResolvedValue('hashed-password');
        mockVerify.mockResolvedValue(true);
        mockAuth.exists.mockResolvedValue(null);
    });

    it('hashes passwords with Argon2id settings', async () => {
        await expect(service.hashPassword('Password123')).resolves.toBe('hashed-password');

        expect(mockHash).toHaveBeenCalledWith('Password123', {
            type: 2,
            memoryCost: 19_456,
            timeCost: 2,
            parallelism: 1,
        });
    });

    it('normalizes email when creating an account and returns safe user fields', async () => {
        const createdAt = new Date('2025-01-02T03:04:05.000Z');
        mockAuth.create.mockResolvedValue({
            _id: 'user-id',
            email: 'person@example.com',
            createdAt,
            password: 'hashed-password',
            __v: 0,
        });

        await expect(service.createUser({
            email: ' Person@Example.com ',
            password: 'Password123',
        })).resolves.toEqual({
            id: 'user-id',
            email: 'person@example.com',
            createdAt,
        });

        expect(mockAuth.exists).toHaveBeenCalledWith({ email: 'person@example.com' });
        expect(mockAuth.create).toHaveBeenCalledWith({
            email: ' Person@Example.com ',
            password: 'Password123',
        });
    });

    it('rejects duplicate accounts without creating a user', async () => {
        mockAuth.exists.mockResolvedValue({ _id: 'existing-id' });

        await expect(service.createUser({
            email: 'PERSON@example.com',
            password: 'Password123',
        })).rejects.toMatchObject({
            message: 'User already exists',
            statusCode: 400,
        });

        expect(mockAuth.create).not.toHaveBeenCalled();
    });

    it('maps MongoDB duplicate-key errors during creation to a 409 AppError', async () => {
        mockAuth.create.mockRejectedValue({ code: 11000 });

        await expect(service.createUser({
            email: 'person@example.com',
            password: 'Password123',
        })).rejects.toMatchObject({
            message: 'Email already exists',
            statusCode: 409,
        });
    });

    it('rethrows other database errors during account creation', async () => {
        const dbError = new Error('Connection lost');
        mockAuth.create.mockRejectedValue(dbError);

        await expect(service.createUser({
            email: 'person@example.com',
            password: 'Password123',
        })).rejects.toBe(dbError);
    });

    it('rejects login when the account does not exist with a generic credentials error', async () => {
        mockAuth.findOne.mockReturnValue({
            select: jest.fn<() => Promise<unknown>>().mockResolvedValue(null),
        });

        await expect(service.loginUser({
            email: 'person@example.com',
            password: 'Password123',
        })).rejects.toMatchObject({
            message: 'Invalid email or password',
            statusCode: 401,
        });
    });

    it('checks the password and returns only the account identity on login', async () => {
        mockAuth.findOne.mockReturnValue({
            select: jest.fn<() => Promise<unknown>>().mockResolvedValue({
                _id: 'user-id',
                email: 'person@example.com',
                password: 'stored-hash',
            }),
        });

        await expect(service.loginUser({
            email: ' Person@Example.com ',
            password: 'Password123',
        })).resolves.toEqual({
            id: 'user-id',
            email: 'person@example.com',
        });

        expect(mockAuth.findOne).toHaveBeenCalledWith({ email: 'person@example.com' });
        expect(mockVerify).toHaveBeenCalledWith('stored-hash', 'Password123');
    });

    it('rejects an incorrect password', async () => {
        mockVerify.mockResolvedValue(false);
        mockAuth.findOne.mockReturnValue({
            select: jest.fn<() => Promise<unknown>>().mockResolvedValue({
                _id: 'user-id',
                email: 'person@example.com',
                password: 'stored-hash',
            }),
        });

        await expect(service.loginUser({
            email: 'person@example.com',
            password: 'WrongPassword1',
        })).rejects.toMatchObject({
            message: 'Invalid email or password',
            statusCode: 401,
        });
    });

    it('returns false for missing password values or Argon2 verification errors', async () => {
        await expect(service.verifyPassword({
            plainPassword: '',
            hashedPassword: 'stored-hash',
        })).resolves.toBe(false);

        mockVerify.mockRejectedValue(new Error('invalid hash'));
        await expect(service.verifyPassword({
            plainPassword: 'Password123',
            hashedPassword: 'invalid-hash',
        })).resolves.toBe(false);
    });

    it('finds the current account and rejects when it no longer exists', async () => {
        const select = jest.fn().mockReturnThis();
        const lean = jest.fn<() => Promise<unknown>>().mockResolvedValue({
            _id: 'user-id',
            email: 'person@example.com',
        });
        mockAuth.findById.mockReturnValue({ select, lean });

        await expect(service.findMyself('user-id')).resolves.toEqual({
            id: 'user-id',
            email: 'person@example.com',
        });
        expect(mockAuth.findById).toHaveBeenCalledWith('user-id');
        expect(select).toHaveBeenCalledWith('_id email');

        mockAuth.findById.mockReturnValue({
            select: jest.fn<(...args: any[]) => any>().mockReturnValue({
                lean: jest.fn<() => Promise<unknown>>().mockResolvedValue(null),
            }),
        });
        await expect(service.findMyself('missing-id')).rejects.toMatchObject({
            message: "User can't be fetched",
            statusCode: 400,
        });
    });

    it('signs and verifies a JWT containing the user id', () => {
        const token = service.generateToken('user-id');

        expect(service.verifyToken(token)).toBe('user-id');
        expect(() => service.verifyToken('invalid-token')).toThrow(
            expect.objectContaining({
                message: 'Invalid Token',
                statusCode: 403,
            }),
        );
    });

    it('returns a consistent AppError for expired tokens', () => {
        const expiredToken = jwt.sign(
            { id: 'user-id' },
            process.env.JWT_SECRET!,
            { expiresIn: -1 },
        );

        expect(() => service.verifyToken(expiredToken)).toThrow(
            expect.objectContaining({
                message: 'Token expired',
                statusCode: 403,
            }),
        );
    });
});
