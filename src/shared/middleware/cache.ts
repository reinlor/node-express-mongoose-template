import type { Request, Response, NextFunction } from "express";
import { redisClient } from "@/config/redis.js";
import { logger, sanitizedError } from "@/shared/utils/index.js";
import { CacheOptions } from "../types/cacheOptions";

const cacheLogger = logger.child({ module: "Cache" });

export const cacheResponse = ({
    prefix,
    ttlSeconds,
    keyGenerator,
}: CacheOptions) => {
    return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
        if (req.method !== "GET" || !redisClient.isReady) {
            return next();
        }

        const identifier = keyGenerator ? keyGenerator(req) : req.originalUrl;
        const cacheKey = `cache:${prefix}:${identifier}`;

        try {
            const cached = await redisClient.get(cacheKey);
            if (cached !== null) {
                const cachedResponse = JSON.parse(cached);
                res.setHeader("X-Cache", "HIT");
                res.status(200).json(cachedResponse);
                return;
            }
        } catch (error) {
            cacheLogger.warn({ err: sanitizedError(error), cacheKey }, "Redis cache read failed");
            return next();
        }

        const originalJson = res.json.bind(res);

        res.json = (body: unknown): Response => {
            const isErrorPayload =
                typeof body === "object" &&
                body !== null &&
                "success" in body &&
                body.success === false;

            if (
                res.statusCode >= 200 &&
                res.statusCode < 300 &&
                !isErrorPayload &&
                redisClient.isReady
            ) {
                redisClient
                    .set(cacheKey, JSON.stringify(body), { EX: ttlSeconds })
                    .catch((error) => {
                        cacheLogger.warn({ err: sanitizedError(error), cacheKey }, "Redis cache write failed");
                    });
            }

            res.setHeader("X-Cache", "MISS");
            return originalJson(body);
        };

        next();
    };
};

export const invalidateCache = async (pattern: string): Promise<void> => {
    if (!redisClient.isReady) return;

    try {
        const keysToDelete: string[] = [];

        for await (const entry of redisClient.scanIterator({
            MATCH: `cache:${pattern}`,
            COUNT: 100,
        })) {
            if (Array.isArray(entry)) {
                keysToDelete.push(...entry);
            } else {
                keysToDelete.push(entry);
            }
        }

        if (keysToDelete.length > 0) {
            await redisClient.del(keysToDelete);
        }
    } catch (error) {
        cacheLogger.warn({ err: sanitizedError(error), pattern }, "Redis cache invalidation failed");
    }
};