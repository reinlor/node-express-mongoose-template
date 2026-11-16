import { createClient } from "redis";
import { logger, sanitizedError } from "../shared/utils"

const redisLogger = logger.child({ module: 'Redis' });
const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';


export const redisClient = createClient({
    url: REDIS_URL
});

redisClient.on('connect', () => redisLogger.info('Redis client connecting...'));
redisClient.on('ready', () => redisLogger.info('Redis client connected and ready to use!'));
redisClient.on('error', (error) => redisLogger.fatal({ err: sanitizedError(error) }, 'Redis Client Error:'));

export const connectRedis = async () => {
    try {
        await redisClient.connect();
    } catch (error) {
        redisLogger.fatal({ err: sanitizedError(error) }, 'Failed to initialize Redis connection');
        throw error; 
    }
}