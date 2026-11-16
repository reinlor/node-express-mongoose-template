import { createClient, RedisClientType } from "redis";
import { logger, sanitizedError } from "../shared/utils"

const redisLogger = logger.child({ module: 'Redis' });
const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';

export const redisClient: RedisClientType = createClient({
    url: REDIS_URL
});

redisClient.on('connect', () => redisLogger.info('Redis client connecting...'));
redisClient.on('ready', () => redisLogger.info('Redis client connected and ready to use!'));
redisClient.on('error', (error) => redisLogger.fatal({ err: sanitizedError(error) }, 'Redis Client Error:'));
redisClient.on('end', () => redisLogger.warn('Redis connection has closed'));
redisClient.on('reconnecting', () => redisLogger.warn('Redis connection lost. Attempting to reconnect...'))

export const connectRedis = async (): Promise<void> => {
    try {
        await redisClient.connect();
    } catch (error) {
        redisLogger.fatal({ err: sanitizedError(error) }, 'Failed to initialize Redis connection');
        throw error;
    }
}

export const disconnectRedis = async (): Promise<void> => {
    try {
        await redisClient.quit();
    } catch (error) {
        redisLogger.fatal(
            { err: sanitizedError(error) },
            'Failed to gracefully close Redis connection'
        );
        throw error;
    }
}

export const isRedisConnected = async () => {
    try {
        if (!redisClient.isOpen) {
            return false;
        }

        const response = await redisClient.ping();
        return response === 'PONG';
    } catch (error) {
        return false
    }
}