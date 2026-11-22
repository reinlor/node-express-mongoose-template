import { createClient } from "redis";
import { env } from './env';
import { logger, sanitizedError } from "../shared/utils";

const redisLogger = logger.child({ module: "Redis" });

const CONNECT_TIMEOUT_MS = 5_000;
const MAX_STARTUP_RETRIES = 10;
const MAX_BACKOFF_MS = 3_000;
const PING_TIMEOUT_MS = 2_000;
const QUIT_TIMEOUT_MS = 5_000;

const resolveRedisUrl = (): string => {
    const url = env.REDIS_URL;

    if (!url) {
        if (env.NODE_ENV === "production") {
            throw new Error("REDIS_URL must be set in production");
        }
        return "redis://localhost:6379";
    }

    try {
        new URL(url);
    } catch {
        throw new Error("REDIS_URL is not a valid URL");
    }
    return url;
};

const withTimeout = <T>(promise: Promise<T>, ms: number, message: string): Promise<T> => {
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(message)), ms);
    });
    return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
};

let hasBeenReady = false;
let shuttingDown = false;

export const redisClient = createClient({
    url: resolveRedisUrl(),
    socket: {
        connectTimeout: CONNECT_TIMEOUT_MS,
        reconnectStrategy: (retries: number) => {
            if (!hasBeenReady && retries >= MAX_STARTUP_RETRIES) {
                return new Error("Unable to establish initial Redis connection");
            }
            const backoff = Math.min(2 ** retries * 50, MAX_BACKOFF_MS);
            const jitter = Math.floor(Math.random() * 100);
            return backoff + jitter;
        },
    },
});

redisClient.on("connect", () => redisLogger.info("Redis socket connected"));
redisClient.on("ready", () => {
    hasBeenReady = true;
    redisLogger.info("Redis client connected and ready to use");
});
redisClient.on("error", (error) =>
    redisLogger.error({ err: sanitizedError(error) }, "Redis client error")
);
redisClient.on("reconnecting", () =>
    redisLogger.warn("Redis connection lost. Attempting to reconnect...")
);
redisClient.on("end", () => {
    if (shuttingDown) {
        redisLogger.info("Redis connection closed");
    } else {
        redisLogger.warn("Redis connection has closed unexpectedly");
    }
});

export const connectRedis = async (): Promise<void> => {
    if (redisClient.isOpen) return;

    try {
        await redisClient.connect();
    } catch (error) {
        redisLogger.error({ err: sanitizedError(error) }, "Failed to initialize Redis connection");
        throw error;
    }
};

export const disconnectRedis = async (): Promise<void> => {
    if (!redisClient.isOpen) return;

    shuttingDown = true;
    try {
        await withTimeout(redisClient.quit(), QUIT_TIMEOUT_MS, "Redis quit timed out");
    } catch (error) {
        redisLogger.error(
            { err: sanitizedError(error) },
            "Redis shutdown failed, forcing disconnect"
        );
        try {
            redisClient.destroy();
        } catch {}
    }
};

export const isRedisConnected = async (): Promise<boolean> => {
    if (!redisClient.isReady) return false;

    try {
        const response = await withTimeout(
            redisClient.ping(),
            PING_TIMEOUT_MS,
            "Redis ping timed out"
        );
        return response === "PONG";
    } catch (error) {
        redisLogger.warn({ err: sanitizedError(error) }, "Redis health check failed");
        return false;
    }
};