import { jest, describe, it, expect, beforeEach, afterEach, afterAll } from '@jest/globals';
import { EventEmitter } from 'events';

const FORCE_CLOSE: 'disconnect' | 'destroy' = 'destroy';

type AnyFn = (...args: any[]) => any;

type FakeClient = EventEmitter & {
    isOpen: boolean;
    isReady: boolean;
    connect: jest.Mock<AnyFn>;
    quit: jest.Mock<AnyFn>;
    disconnect: jest.Mock<AnyFn>;
    destroy: jest.Mock<AnyFn>;
    ping: jest.Mock<AnyFn>;
};

type MockLogger = {
    info: jest.Mock<AnyFn>;
    warn: jest.Mock<AnyFn>;
    error: jest.Mock<AnyFn>;
    fatal: jest.Mock<AnyFn>;
    debug: jest.Mock<AnyFn>;
    child: () => MockLogger;
};

type RedisModule = typeof import('../../src/config/redis');

const mockLogger: MockLogger = {
    info: jest.fn<AnyFn>(),
    warn: jest.fn<AnyFn>(),
    error: jest.fn<AnyFn>(),
    fatal: jest.fn<AnyFn>(),
    debug: jest.fn<AnyFn>(),
    child: () => mockLogger,
};

const mockCreateClient = jest.fn<AnyFn>();

jest.unstable_mockModule('redis', () => ({
    createClient: (...args: unknown[]) => mockCreateClient(...args),
}));

jest.unstable_mockModule('../../src/config/env', () => ({
    env: {
        get NODE_ENV() {
            return process.env.NODE_ENV;
        },
        get REDIS_URL() {
            return process.env.REDIS_URL;
        },
    },
}));

jest.unstable_mockModule('../../src/shared/utils', () => ({
    logger: mockLogger,
    sanitizedError: () => ({ sanitized: true }),
}));

const createFakeClient = (): FakeClient => {
    const client = new EventEmitter() as FakeClient;
    client.isOpen = false;
    client.isReady = false;
    client.connect = jest.fn<AnyFn>().mockImplementation(async () => {
        client.isOpen = true;
    });
    client.quit = jest.fn<AnyFn>().mockImplementation(async () => {
        client.isOpen = false;
        client.emit('end');
        return 'OK';
    });
    client.disconnect = jest.fn<AnyFn>().mockImplementation(async () => {
        client.isOpen = false;
    });
    client.destroy = jest.fn<AnyFn>().mockImplementation(() => {
        client.isOpen = false;
    });
    client.ping = jest.fn<AnyFn>().mockResolvedValue('PONG');
    return client;
};

const loadModule = async (): Promise<RedisModule> => {
    jest.resetModules();
    return import('../../src/config/redis');
};

const setEnv = (key: string, value: string | undefined): void => {
    if (value === undefined) {
        delete process.env[key];
    } else {
        process.env[key] = value;
    }
};

const allLogCalls = (): unknown[][] =>
    [mockLogger.info, mockLogger.warn, mockLogger.error, mockLogger.fatal, mockLogger.debug].flatMap(
        (fn) => fn.mock.calls
    );

const getReconnectStrategy = () =>
    (mockCreateClient.mock.calls[0][0] as any).socket.reconnectStrategy as (
        retries: number
    ) => number | Error;

const ORIGINAL_ENV = process.env;
let fakeClient: FakeClient;

beforeEach(() => {
    jest.clearAllMocks();
    process.env = { ...ORIGINAL_ENV };
    setEnv('REDIS_URL', undefined);
    setEnv('NODE_ENV', 'test');

    fakeClient = createFakeClient();
    mockCreateClient.mockImplementation(() => fakeClient);
});

afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
});

afterAll(() => {
    process.env = ORIGINAL_ENV;
});

describe('client configuration', () => {
    it('exports the client returned by createClient', async () => {
        const { redisClient } = await loadModule();
        expect(redisClient).toBe(fakeClient);
    });

    it('uses REDIS_URL when it is set', async () => {
        setEnv('REDIS_URL', 'redis://user:secret-pass@cache.internal:6379');
        await loadModule();

        expect(mockCreateClient).toHaveBeenCalledTimes(1);
        expect(mockCreateClient).toHaveBeenCalledWith(
            expect.objectContaining({ url: 'redis://user:secret-pass@cache.internal:6379' })
        );
    });

    it('falls back to localhost outside production', async () => {
        await loadModule();
        expect(mockCreateClient).toHaveBeenCalledWith(
            expect.objectContaining({ url: 'redis://localhost:6379' })
        );
    });

    it('throws in production when REDIS_URL is missing', async () => {
        setEnv('NODE_ENV', 'production');

        await expect(loadModule()).rejects.toThrow('REDIS_URL must be set in production');
        expect(mockCreateClient).not.toHaveBeenCalled();
    });

    it('throws a generic error for a malformed URL without leaking its value', async () => {
        setEnv('REDIS_URL', '::not-a-url::secret-pass');

        let caught: Error | undefined;
        try {
            await loadModule();
        } catch (error) {
            caught = error as Error;
        }

        expect(caught?.message).toBe('REDIS_URL is not a valid URL');
        expect(caught?.message).not.toContain('secret-pass');
        expect(mockCreateClient).not.toHaveBeenCalled();
    });

    it('sets a connect timeout and a reconnect strategy', async () => {
        await loadModule();
        const options = mockCreateClient.mock.calls[0][0] as any;

        expect(options.socket.connectTimeout).toBe(5_000);
        expect(typeof options.socket.reconnectStrategy).toBe('function');
    });
});

describe('reconnectStrategy', () => {
    it('gives up with an Error after 10 retries while Redis has never been ready', async () => {
        await loadModule();
        const strategy = getReconnectStrategy();

        expect(typeof strategy(9)).toBe('number');
        expect(strategy(10)).toBeInstanceOf(Error);
        expect(strategy(11)).toBeInstanceOf(Error);
    });

    it('keeps retrying forever once Redis has been ready at least once', async () => {
        await loadModule();
        const strategy = getReconnectStrategy();

        fakeClient.emit('ready');

        expect(typeof strategy(10)).toBe('number');
        expect(typeof strategy(500)).toBe('number');
    });

    it.each([
        [0, 50],
        [1, 100],
        [2, 200],
        [3, 400],
        [4, 800],
        [5, 1_600],
        [6, 3_000],
        [9, 3_000],
    ])('retry %i waits %i ms (exponential, capped at 3s, jitter mocked to 0)', async (retries, expected) => {
        jest.spyOn(Math, 'random').mockReturnValue(0);
        await loadModule();

        expect(getReconnectStrategy()(retries)).toBe(expected);
    });

    it('adds up to 99 ms of jitter', async () => {
        jest.spyOn(Math, 'random').mockReturnValue(0.999);
        await loadModule();

        expect(getReconnectStrategy()(0)).toBe(50 + 99);
    });
});

describe('event listeners', () => {
    it('registers a listener for every lifecycle event', async () => {
        await loadModule();

        for (const event of ['connect', 'ready', 'error', 'reconnecting', 'end']) {
            expect(fakeClient.listenerCount(event)).toBe(1);
        }
    });

    it("does not crash the process on an 'error' event", async () => {
        await loadModule();
        expect(() => fakeClient.emit('error', new Error('boom'))).not.toThrow();
    });

    it("logs client errors at 'error' level (not 'fatal') through the sanitizer", async () => {
        await loadModule();
        fakeClient.emit('error', new Error('boom redis://:secret-pass@host'));

        expect(mockLogger.error).toHaveBeenCalledWith({ err: { sanitized: true } }, 'Redis client error');
        expect(mockLogger.fatal).not.toHaveBeenCalled();
    });

    it("logs 'connect' and 'ready' at info level", async () => {
        await loadModule();

        fakeClient.emit('connect');
        expect(mockLogger.info).toHaveBeenCalledWith('Redis socket connected');

        fakeClient.emit('ready');
        expect(mockLogger.info).toHaveBeenCalledWith('Redis client connected and ready to use');
    });

    it("logs 'reconnecting' at warn level", async () => {
        await loadModule();
        fakeClient.emit('reconnecting');

        expect(mockLogger.warn).toHaveBeenCalledWith('Redis connection lost. Attempting to reconnect...');
    });

    it('warns when the connection ends unexpectedly', async () => {
        await loadModule();
        fakeClient.emit('end');

        expect(mockLogger.warn).toHaveBeenCalledWith('Redis connection has closed unexpectedly');
    });

    it("logs 'end' at info level (no warning) during an intentional shutdown", async () => {
        const { disconnectRedis } = await loadModule();
        fakeClient.isOpen = true;

        await disconnectRedis();

        expect(mockLogger.info).toHaveBeenCalledWith('Redis connection closed');
        expect(mockLogger.warn).not.toHaveBeenCalled();
    });

    it('never logs the connection URL or raw error content', async () => {
        setEnv('REDIS_URL', 'redis://user:secret-pass@cache.internal:6379');
        await loadModule();

        fakeClient.emit('connect');
        fakeClient.emit('ready');
        fakeClient.emit('error', new Error('ECONNREFUSED redis://user:secret-pass@cache.internal:6379'));
        fakeClient.emit('reconnecting');
        fakeClient.emit('end');

        expect(JSON.stringify(allLogCalls())).not.toContain('secret-pass');
    });
});

describe('connectRedis', () => {
    it('connects the client when it is closed', async () => {
        const { connectRedis } = await loadModule();

        await connectRedis();

        expect(fakeClient.connect).toHaveBeenCalledTimes(1);
    });

    it('is idempotent: a second call does not reconnect', async () => {
        const { connectRedis } = await loadModule();

        await connectRedis();
        await connectRedis();

        expect(fakeClient.connect).toHaveBeenCalledTimes(1);
    });

    it('logs a sanitized error and rethrows when connecting fails', async () => {
        const failure = new Error('connect failed');
        fakeClient.connect.mockRejectedValue(failure);
        const { connectRedis } = await loadModule();

        await expect(connectRedis()).rejects.toBe(failure);

        expect(mockLogger.error).toHaveBeenCalledWith(
            { err: { sanitized: true } },
            'Failed to initialize Redis connection'
        );
    });
});

describe('disconnectRedis', () => {
    it('is a no-op when the client is not open', async () => {
        const { disconnectRedis } = await loadModule();
        fakeClient.isOpen = false;

        await expect(disconnectRedis()).resolves.toBeUndefined();

        expect(fakeClient.quit).not.toHaveBeenCalled();
        expect(fakeClient[FORCE_CLOSE]).not.toHaveBeenCalled();
    });

    it('quits gracefully without forcing a disconnect', async () => {
        const { disconnectRedis } = await loadModule();
        fakeClient.isOpen = true;

        await disconnectRedis();

        expect(fakeClient.quit).toHaveBeenCalledTimes(1);
        expect(fakeClient[FORCE_CLOSE]).not.toHaveBeenCalled();
    });

    it('is safe to call twice (e.g. SIGINT followed by SIGTERM)', async () => {
        const { disconnectRedis } = await loadModule();
        fakeClient.isOpen = true;

        await disconnectRedis();
        await disconnectRedis();

        expect(fakeClient.quit).toHaveBeenCalledTimes(1);
    });

    it('falls back to a forced close, without throwing, when quit() rejects', async () => {
        fakeClient.quit.mockRejectedValue(new Error('quit failed'));
        const { disconnectRedis } = await loadModule();
        fakeClient.isOpen = true;

        await expect(disconnectRedis()).resolves.toBeUndefined();

        expect(fakeClient[FORCE_CLOSE]).toHaveBeenCalledTimes(1);
        expect(mockLogger.error).toHaveBeenCalledWith(
            { err: { sanitized: true } },
            'Redis shutdown failed, forcing disconnect'
        );
        expect(mockLogger.fatal).not.toHaveBeenCalled();
    });

    it('falls back to a forced close when quit() hangs past the timeout', async () => {
        fakeClient.quit.mockImplementation(() => new Promise(() => {})); 
        const { disconnectRedis } = await loadModule();
        fakeClient.isOpen = true;

        jest.useFakeTimers();
        const pending = disconnectRedis();
        jest.advanceTimersByTime(5_000);
        await pending;

        expect(fakeClient[FORCE_CLOSE]).toHaveBeenCalledTimes(1);
    });

    it('swallows errors thrown by the forced close', async () => {
        fakeClient.quit.mockRejectedValue(new Error('quit failed'));
        fakeClient[FORCE_CLOSE].mockImplementation(() => {
            throw new Error('The client is closed');
        });
        const { disconnectRedis } = await loadModule();
        fakeClient.isOpen = true;

        await expect(disconnectRedis()).resolves.toBeUndefined();
    });
});

describe('isRedisConnected', () => {
    it('returns false without pinging when the client is not ready', async () => {
        const { isRedisConnected } = await loadModule();
        fakeClient.isReady = false;

        await expect(isRedisConnected()).resolves.toBe(false);
        expect(fakeClient.ping).not.toHaveBeenCalled();
    });

    it('returns false while reconnecting (open but not ready) instead of queueing a ping', async () => {
        const { isRedisConnected } = await loadModule();
        fakeClient.isOpen = true;
        fakeClient.isReady = false;

        await expect(isRedisConnected()).resolves.toBe(false);
        expect(fakeClient.ping).not.toHaveBeenCalled();
    });

    it('returns true when the client is ready and answers PONG', async () => {
        const { isRedisConnected } = await loadModule();
        fakeClient.isReady = true;

        await expect(isRedisConnected()).resolves.toBe(true);
        expect(fakeClient.ping).toHaveBeenCalledTimes(1);
    });

    it('returns false when ping returns something other than PONG', async () => {
        fakeClient.ping.mockResolvedValue('NOPE');
        const { isRedisConnected } = await loadModule();
        fakeClient.isReady = true;

        await expect(isRedisConnected()).resolves.toBe(false);
    });

    it('returns false and logs a sanitized warning when ping rejects', async () => {
        fakeClient.ping.mockRejectedValue(new Error('socket closed'));
        const { isRedisConnected } = await loadModule();
        fakeClient.isReady = true;

        await expect(isRedisConnected()).resolves.toBe(false);

        expect(mockLogger.warn).toHaveBeenCalledWith(
            { err: { sanitized: true } },
            'Redis health check failed'
        );
    });

    it('returns false when ping hangs past the timeout instead of hanging the health check', async () => {
        fakeClient.ping.mockImplementation(() => new Promise(() => {})); 
        const { isRedisConnected } = await loadModule();
        fakeClient.isReady = true;

        jest.useFakeTimers();
        const pending = isRedisConnected();
        jest.advanceTimersByTime(2_000);

        await expect(pending).resolves.toBe(false);
        expect(mockLogger.warn).toHaveBeenCalledWith(
            { err: { sanitized: true } },
            'Redis health check failed'
        );
    });
});