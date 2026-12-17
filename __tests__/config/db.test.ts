export { };
import { jest } from '@jest/globals';

const TEST_MONGODB_URI = 'mongodb://127.0.0.1:27017/jest-only-db';
const eventHandlers = new Map<string, (...args: unknown[]) => void>();

const mockConnection = {
    host: 'localhost',
    readyState: 0,
    on: jest.fn((event: string, listener: (...args: unknown[]) => void) => {
        eventHandlers.set(event, listener);
        return mockConnection;
    }),
};

const mockMongoose = {
    connection: mockConnection,
    connect: jest.fn(async (..._args: unknown[]): Promise<unknown> => {
        mockConnection.readyState = 1;
        return mockMongoose;
    }),
    disconnect: jest.fn(async (): Promise<void> => {
        mockConnection.readyState = 0;
    }),
};

jest.unstable_mockModule('mongoose', () => ({
    default: mockMongoose,
}));

jest.unstable_mockModule('../../src/config/env', () => ({
    env: {
        get MONGODB_URI() {
            return process.env.MONGODB_URI;
        },
        get NODE_ENV() {
            return process.env.NODE_ENV;
        },
    },
}));

const mockLogger = {
    child: jest.fn(() => mockLogger),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
};

const mockSanitizedError = jest.fn((error: unknown) => ({
    name: error instanceof Error ? error.name : 'UnknownError',
    message: '[sanitized]',
}));

jest.unstable_mockModule('../../src/shared/utils', () => ({
    logger: mockLogger,
    sanitizedError: mockSanitizedError,
}));

const {
    connectDB,
    disconnectDB,
    isDbConnected,
    isDbDisconnected,
} = await import('../../src/config/db');

function resetGlobalDbCache(): void {
    const cache = (globalThis as any).mongooseCache as
        | {
            conn: unknown | null;
            promise: Promise<unknown> | null;
            disconnectPromise?: Promise<void> | null;
        }
        | undefined;

    if (cache) {
        cache.conn = null;
        cache.promise = null;
        cache.disconnectPromise = null;
    }
}

const originalMongoUri = process.env.MONGODB_URI;
const originalNodeEnv = process.env.NODE_ENV;

function restoreEnvironmentVariable(
    key: 'MONGODB_URI' | 'NODE_ENV',
    value: string | undefined,
): void {
    if (value === undefined) {
        delete process.env[key];
    } else {
        process.env[key] = value;
    }
}

afterAll(() => {
    restoreEnvironmentVariable('MONGODB_URI', originalMongoUri);
    restoreEnvironmentVariable('NODE_ENV', originalNodeEnv);
});

beforeEach(() => {
    resetGlobalDbCache();

    process.env.MONGODB_URI = TEST_MONGODB_URI;
    process.env.NODE_ENV = 'test';

    mockConnection.readyState = 0;
    mockMongoose.connect.mockReset();
    mockMongoose.disconnect.mockReset();
    mockConnection.on.mockClear();

    mockLogger.child.mockClear();
    mockLogger.info.mockClear();
    mockLogger.warn.mockClear();
    mockLogger.error.mockClear();
    mockSanitizedError.mockClear();

    mockMongoose.connect.mockImplementation(async (..._args: unknown[]) => {
        mockConnection.readyState = 1;
        return mockMongoose;
    });

    mockMongoose.disconnect.mockImplementation(async () => {
        mockConnection.readyState = 0;
    });
});

describe('Database Connection Module (db.ts)', () => {
    describe('connectDB', () => {
        it('connects successfully using the test URI and expected options', async () => {
            const db = await connectDB();

            expect(mockMongoose.connect).toHaveBeenCalledTimes(1);
            expect(mockMongoose.connect).toHaveBeenCalledWith(
                TEST_MONGODB_URI,
                expect.objectContaining({
                    bufferCommands: false,
                    maxPoolSize: 10,
                    serverSelectionTimeoutMS: 30_000,
                    socketTimeoutMS: 0,
                    autoIndex: true,
                }),
            );
            expect(db).toBe(mockMongoose);
        });

        it('disables automatic index creation in production', async () => {
            process.env.NODE_ENV = 'production';

            await connectDB();

            expect(mockMongoose.connect).toHaveBeenCalledWith(
                TEST_MONGODB_URI,
                expect.objectContaining({ autoIndex: false }),
            );
        });

        it('returns the cached connection on subsequent calls', async () => {
            const db1 = await connectDB();
            const db2 = await connectDB();

            expect(mockMongoose.connect).toHaveBeenCalledTimes(1);
            expect(db1).toBe(db2);
        });

        it('shares one connection attempt between simultaneous callers', async () => {
            let resolveConnection!: (value: unknown) => void;

            mockMongoose.connect.mockImplementation(
                (..._args: unknown[]) =>
                    new Promise<unknown>((resolve) => {
                        resolveConnection = resolve;
                    }),
            );

            const firstCall = connectDB();
            const secondCall = connectDB();
            const thirdCall = connectDB();

            expect(mockMongoose.connect).toHaveBeenCalledTimes(1);

            mockConnection.readyState = 1;
            resolveConnection(mockMongoose);

            const [db1, db2, db3] = await Promise.all([
                firstCall,
                secondCall,
                thirdCall,
            ]);

            expect(db1).toBe(mockMongoose);
            expect(db2).toBe(db1);
            expect(db3).toBe(db1);
            expect(mockMongoose.connect).toHaveBeenCalledTimes(1);
        });

        it('throws a clear error when MONGODB_URI is missing', async () => {
            delete process.env.MONGODB_URI;

            await expect(connectDB()).rejects.toThrow(
                'Please define the MONGODB_URI environment variable',
            );

            expect(mockMongoose.connect).not.toHaveBeenCalled();
        });

        it('rejects a whitespace-only MONGODB_URI', async () => {
            process.env.MONGODB_URI = '   ';

            await expect(connectDB()).rejects.toThrow(
                'Please define the MONGODB_URI environment variable',
            );

            expect(mockMongoose.connect).not.toHaveBeenCalled();
        });

        it('clears the rejected promise when a connection attempt fails', async () => {
            const connectionError = new Error('Connection failed');
            mockMongoose.connect.mockRejectedValueOnce(connectionError);

            await expect(connectDB()).rejects.toBe(connectionError);
            expect(mockMongoose.connect).toHaveBeenCalledTimes(1);
            expect(mockSanitizedError).toHaveBeenCalledWith(connectionError);

            const db = await connectDB();

            expect(mockMongoose.connect).toHaveBeenCalledTimes(2);
            expect(db).toBe(mockMongoose);
        });

        it('does not pass the raw connection error to the logger', async () => {
            const secret = 'mongodb://admin:SuperSecret@localhost:27017/private';
            const connectionError = new Error(`Failed to connect to ${secret}`);

            mockMongoose.connect.mockRejectedValueOnce(connectionError);

            await expect(connectDB()).rejects.toBe(connectionError);

            expect(mockSanitizedError).toHaveBeenCalledWith(connectionError);
            expect(mockLogger.error).toHaveBeenCalledWith(
                {
                    error: {
                        name: 'Error',
                        message: '[sanitized]',
                    },
                },
                'Database connection error',
            );

            expect(JSON.stringify(mockLogger.error.mock.calls)).not.toContain(secret);
            expect(JSON.stringify(mockLogger.error.mock.calls)).not.toContain('SuperSecret');
        });

        it('trims whitespace around the configured URI', async () => {
            process.env.MONGODB_URI = `  ${TEST_MONGODB_URI}  `;

            await connectDB();

            expect(mockMongoose.connect).toHaveBeenCalledWith(
                TEST_MONGODB_URI,
                expect.any(Object),
            );
        });

        it('reuses an already-connected default Mongoose connection', async () => {
            mockConnection.readyState = 1;

            const db = await connectDB();

            expect(db).toBe(mockMongoose);
            expect(mockMongoose.connect).not.toHaveBeenCalled();
        });

        it('does not start a second connection when Mongoose is connecting outside the cache', async () => {
            mockConnection.readyState = 2;

            await expect(connectDB()).rejects.toThrow(
                'MongoDB is already connecting outside the database connection manager',
            );
            expect(mockMongoose.connect).not.toHaveBeenCalled();
        });

        it('does not start a connection while Mongoose is disconnecting outside the cache', async () => {
            mockConnection.readyState = 3;

            await expect(connectDB()).rejects.toThrow(
                'MongoDB is still disconnecting; retry the connection after it completes',
            );
            expect(mockMongoose.connect).not.toHaveBeenCalled();
        });
    });

    describe('connection state helpers', () => {
        it('returns true when readyState is 0 (disconnected)', () => {
            mockConnection.readyState = 0;

            expect(isDbDisconnected()).toBe(true);
            expect(isDbConnected()).toBe(false);
        });

        it('returns false for isDbDisconnected when readyState is 1 (connected)', () => {
            mockConnection.readyState = 1;

            expect(isDbDisconnected()).toBe(false);
            expect(isDbConnected()).toBe(true);
        });

        it('returns false for both checks when readyState is 2 (connecting)', () => {
            mockConnection.readyState = 2;

            expect(isDbDisconnected()).toBe(false);
            expect(isDbConnected()).toBe(false);
        });

        it('returns true for isDbDisconnected when readyState is 3 (disconnecting)', () => {
            mockConnection.readyState = 3;

            expect(isDbDisconnected()).toBe(true);
            expect(isDbConnected()).toBe(false);
        });
    });

    describe('disconnectDB', () => {
        it('disconnects an established connection and clears the cache', async () => {
            await connectDB();
            expect(mockConnection.readyState).toBe(1);

            await disconnectDB();

            expect(mockMongoose.disconnect).toHaveBeenCalledTimes(1);
            expect(mockConnection.readyState).toBe(0);

            await connectDB();
            expect(mockMongoose.connect).toHaveBeenCalledTimes(2);
        });

        it('does nothing when Mongoose is already disconnected', async () => {
            mockConnection.readyState = 0;

            await expect(disconnectDB()).resolves.toBeUndefined();
            expect(mockMongoose.disconnect).not.toHaveBeenCalled();
        });

        it('waits for an in-progress connection before disconnecting', async () => {
            let resolveConnection!: (value: unknown) => void;

            mockMongoose.connect.mockImplementation(
                (..._args: unknown[]) =>
                    new Promise<unknown>((resolve) => {
                        resolveConnection = resolve;
                    }),
            );

            const connectionPromise = connectDB();
            const disconnectionPromise = disconnectDB();

            expect(mockMongoose.disconnect).not.toHaveBeenCalled();

            mockConnection.readyState = 1;
            resolveConnection(mockMongoose);

            await Promise.all([connectionPromise, disconnectionPromise]);

            expect(mockMongoose.disconnect).toHaveBeenCalledTimes(1);
            expect(mockConnection.readyState).toBe(0);
        });

        it('does not call mongoose.disconnect after an initial connection failure', async () => {
            mockMongoose.connect.mockRejectedValueOnce(
                new Error('Initial connection failed'),
            );

            await expect(connectDB()).rejects.toThrow('Initial connection failed');
            await expect(disconnectDB()).resolves.toBeUndefined();

            expect(mockMongoose.disconnect).not.toHaveBeenCalled();
        });

        it('serializes a reconnect request behind an in-progress disconnection', async () => {
            await connectDB();

            let resolveDisconnect!: () => void;
            mockMongoose.disconnect.mockImplementation(
                () =>
                    new Promise<void>((resolve) => {
                        mockConnection.readyState = 3;
                        resolveDisconnect = () => {
                            mockConnection.readyState = 0;
                            resolve();
                        };
                    }),
            );

            const disconnectPromise = disconnectDB();
            const reconnectPromise = connectDB();

            expect(mockMongoose.disconnect).toHaveBeenCalledTimes(1);
            expect(mockMongoose.connect).toHaveBeenCalledTimes(1);

            resolveDisconnect();
            await Promise.all([disconnectPromise, reconnectPromise]);

            expect(mockMongoose.connect).toHaveBeenCalledTimes(2);
            expect(mockConnection.readyState).toBe(1);
        });

        it('shares one operation between simultaneous disconnection requests', async () => {
            await connectDB();

            let resolveDisconnect!: () => void;
            mockMongoose.disconnect.mockImplementation(
                () =>
                    new Promise<void>((resolve) => {
                        resolveDisconnect = () => {
                            mockConnection.readyState = 0;
                            resolve();
                        };
                    }),
            );

            const firstDisconnect = disconnectDB();
            const secondDisconnect = disconnectDB();

            expect(mockMongoose.disconnect).toHaveBeenCalledTimes(1);

            resolveDisconnect();
            await Promise.all([firstDisconnect, secondDisconnect]);

            expect(mockMongoose.disconnect).toHaveBeenCalledTimes(1);
        });

        it('propagates a disconnection error and preserves a still-connected cache', async () => {
            await connectDB();
            const disconnectionError = new Error('Disconnection failed');

            mockMongoose.disconnect.mockRejectedValueOnce(disconnectionError);

            await expect(disconnectDB()).rejects.toBe(disconnectionError);
            expect(mockSanitizedError).toHaveBeenCalledWith(disconnectionError);

            const db = await connectDB();
            expect(db).toBe(mockMongoose);
            expect(mockMongoose.connect).toHaveBeenCalledTimes(1);
        });

        it('clears the cache when disconnection rejects after the connection closes', async () => {
            await connectDB();

            const disconnectionError = new Error('Disconnect completed with an error');
            mockMongoose.disconnect.mockImplementationOnce(async () => {
                mockConnection.readyState = 0;
                throw disconnectionError;
            });

            await expect(disconnectDB()).rejects.toBe(disconnectionError);

            await connectDB();
            expect(mockMongoose.connect).toHaveBeenCalledTimes(2);
        });

        it('does not pass the raw disconnection error to the logger', async () => {
            await connectDB();

            const secret = 'mongodb://admin:SuperSecret@localhost:27017/private';
            const disconnectionError = new Error(`Failed to disconnect ${secret}`);
            mockMongoose.disconnect.mockRejectedValueOnce(disconnectionError);

            await expect(disconnectDB()).rejects.toBe(disconnectionError);

            expect(mockLogger.error).toHaveBeenCalledWith(
                {
                    error: {
                        name: 'Error',
                        message: '[sanitized]',
                    },
                },
                'Database disconnection error',
            );
            expect(JSON.stringify(mockLogger.error.mock.calls)).not.toContain(secret);
            expect(JSON.stringify(mockLogger.error.mock.calls)).not.toContain('SuperSecret');
        });
    });

    describe('Mongoose connection event listeners', () => {
        it('registers the expected connection event listeners', () => {
            expect(eventHandlers.has('connected')).toBe(true);
            expect(eventHandlers.has('error')).toBe(true);
            expect(eventHandlers.has('disconnected')).toBe(true);
            expect(eventHandlers.has('reconnected')).toBe(true);
        });

        it('sanitizes errors emitted by the Mongoose error event', () => {
            const secret = 'mongodb://admin:SuperSecret@localhost:27017/private';
            const connectionError = new Error(`Mongoose failed to connect to ${secret}`);

            eventHandlers.get('error')?.(connectionError);

            expect(mockSanitizedError).toHaveBeenCalledWith(connectionError);
            expect(mockLogger.error).toHaveBeenCalledWith(
                {
                    error: {
                        name: 'Error',
                        message: '[sanitized]',
                    },
                },
                'Mongoose connection error event',
            );
            expect(JSON.stringify(mockLogger.error.mock.calls)).not.toContain(secret);
        });

        it('logs the non-error connection lifecycle events', () => {
            eventHandlers.get('connected')?.();
            eventHandlers.get('disconnected')?.();
            eventHandlers.get('reconnected')?.();

            expect(mockLogger.info).toHaveBeenCalledWith(
                'Database connected successfully',
            );
            expect(mockLogger.warn).toHaveBeenCalledWith(
                'Mongoose disconnected event fired',
            );
            expect(mockLogger.info).toHaveBeenCalledWith('Mongoose reconnected');
        });
    });
});
