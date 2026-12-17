import { redisClient } from "@/config/redis.js";
import rateLimit, { type RateLimitRequestHandler } from "express-rate-limit";
import { RedisStore } from "rate-limit-redis";
import { env } from "@/config/env.js";
import { logger, sanitizedError } from "@/shared/utils/index.js";
import { AppError } from "./errorHandler";

const rateLimitLogger = logger.child({ module: "RateLimit" });

interface RateLimiterOptions {
    prefix: string;
    windowMs: number;
    max: number;
    message?: string;
    skipSuccessfulRequests?: boolean;
}

export const createRateLimiter = ({
    prefix,
    windowMs,
    max,
    message = "Too many requests, please try again later.",
    skipSuccessfulRequests = false,
}: RateLimiterOptions): RateLimitRequestHandler => {
    return rateLimit({
        windowMs,
        max,
        skipSuccessfulRequests,
        standardHeaders: "draft-7",
        legacyHeaders: false,
        passOnStoreError: true,
        validate: { creationStack: false },
        skip: () => env.NODE_ENV === "test",
        handler: (req, res, next) => {
            rateLimitLogger.warn({ ip: req.ip, path: req.originalUrl, prefix }, "Rate limit exceeded");
            next(new AppError(message, 429));
        },
        store: new RedisStore({
            prefix: `rl:${prefix}:`,
            sendCommand: async (...args: string[]) => {
                try {
                    return await redisClient.sendCommand(args);
                } catch (error) {
                    rateLimitLogger.warn({ err: sanitizedError(error) }, "Redis rate-limit command failed");
                    throw error;
                }
            },
        }),
    });
};

const createLazyRateLimiter = (options: RateLimiterOptions): RateLimitRequestHandler => {
    let limiter: RateLimitRequestHandler | null = null;

    return ((req, res, next) => {
        if (!limiter) {
            limiter = createRateLimiter(options);
        }
        return limiter(req, res, next);
    }) as RateLimitRequestHandler;
};

// 100 requests per 15 minutes per IP
export const apiRateLimiter = createLazyRateLimiter({
    prefix: "api",
    windowMs: 15 * 60 * 1000,
    max: 100,
});

// 10 attempts per 15 minutes
export const authRateLimiter = createLazyRateLimiter({
    prefix: "auth",
    windowMs: 15 * 60 * 1000,
    max: 10,
    message: "Too many authentication attempts, please try again in 15 minutes.",
});

// 5 failed attempts per 60 seconds
export const loginRateLimiter = createLazyRateLimiter({
    prefix: "login",
    windowMs: 60 * 1000,
    max: 5,
    skipSuccessfulRequests: true,
    message: "Too many login attempts, please try again in a minute.",
});

// 5 accounts per hour per IP
export const registerRateLimiter = createLazyRateLimiter({
    prefix: "register",
    windowMs: 60 * 60 * 1000,
    max: 5,
    message: "Too many registration attempts, please try again later.",
});
