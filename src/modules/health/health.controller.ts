import { isDbConnected } from "@/config/db";
import { isRedisConnected } from "@/config/redis";
import { AppError } from "@/shared/middleware/errorHandler";
import { ApiSuccessResponse } from "@/shared/types/apiResponse";
import { ReadinessPayload } from "./health.types";
import { Response, Request, NextFunction } from "express";

export const readiness = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const dbConnected = isDbConnected();
        const redisConnected = await isRedisConnected();

        if (!dbConnected || !redisConnected) {
            throw new AppError("Service Unavailable", 503);
        }

        const payload: ApiSuccessResponse<ReadinessPayload> = {
            success: true,
            data: {
                status: "healthy",
                uptime: process.uptime(),
                isDbConnected: dbConnected,
                isRedisConnected: redisConnected,
                timestamp: new Date().toISOString(),
            },
        }
        return res.status(200).json(payload);
    } catch (err: unknown) {
        next(err)
    }
}