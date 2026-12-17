import { Request, Response, NextFunction } from "express";
import { authSchema } from "./auth.schema";
import * as service from "./auth.service"
import { env } from "@/config/env";
import { AppError } from "@/shared/middleware/errorHandler";
import { ApiSuccessResponse } from "@/shared/types/apiResponse";
import { Payload } from "./auth.types";

export const createAccount = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const validation = authSchema.safeParse(req.body);

        if (!validation.success) {
            throw new AppError("Validation Failed", 400)
        }
        const { email, password } = validation.data;

        const newUser = await service.createUser({ email, password })

        const payload: ApiSuccessResponse<Payload> = {
            success: true,
            data: {
                id: newUser?.id,
                email: newUser?.email,
                createdAt: newUser?.createdAt,
            }
        }
        return res.status(201).json(payload);
    } catch (error) {
        next(error)
    }
}

export const loginAccount = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const validation = authSchema.safeParse(req.body);

        if (!validation.success) {
            throw new AppError("Validation Failed", 400);
        }

        const { email, password } = validation.data;
        const user = await service.loginUser({ email, password })
        const token = service.generateToken(user.id)

        res.cookie('token', token, {
            httpOnly: true,
            secure: env.isProduction,
            sameSite: env.isProduction ? 'none' : 'lax',
            partitioned: true,
            maxAge: 7 * 24 * 60 * 60 * 1000
        });

        const payload: ApiSuccessResponse<Payload> = {
            success: true,
            data: user
        }

        return res.status(200).json(payload)
    } catch (error) {
        next(error)
    }
}

export const getMe = async (req: Request, res: Response, next: NextFunction) => {
    try {
        if (!req.user) {
            throw new AppError("Token not found", 401)
        }
        const id = req.user.id;
        const user = await service.findMyself(id)

        const payload: ApiSuccessResponse<Payload> = {
            success: true,
            data: user
        }

        return res.status(200).json(payload)
    } catch (error) {
        next(error)
    }
}

export const logoutUser = async (req: Request, res: Response, next: NextFunction) => {
    try {
        res.cookie('token', '', {
            httpOnly: true,
            expires: new Date(0)
        });

        res.status(200).json({ "success": true });
    } catch (error) {
        next(error)
    }
}