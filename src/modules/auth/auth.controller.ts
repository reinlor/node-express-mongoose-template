import { Request, Response, NextFunction } from "express";
import { authSchema } from "./auth.schema";
import * as service from "./auth.service"
import { env } from "@/config/env";

export const createAccount = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const validation = authSchema.safeParse(req.body);

        if (!validation.success) {
            res.status(400).json({
                message: 'Validation failed',
                errors: validation.error.issues.map((issue) => ({
                    field: issue.path.join('.'),
                    message: issue.message,
                }))
            });
            return;
        }
        const { email, password } = validation.data;

        const newUser = await service.createUser({ email, password })

        return res.status(201).json({
            success: true,
            data: {
                email: newUser?.email,
                createdAt: newUser?.createdAt,
            }
        })
    } catch (error) {
        next(error)
    }
}

export const loginAccount = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const validation = authSchema.safeParse(req.body);

        if (!validation.success) {
            res.status(400).json({
                message: 'Validation failed',
                errors: validation.error.issues.map((issue) => ({
                    field: issue.path.join('.'),
                    message: issue.message,
                }))
            });
            return;
        }

        const { email, password } = validation.data;
        const user = await service.loginUser({ email, password })
        if (!user) return;
        const token = service.generateToken(user.id)

        res.cookie('token', token, {
            httpOnly: true,
            secure: env.isProduction,
            sameSite: env.isProduction ? 'none' : 'lax',
            partitioned: true,
            maxAge: 7 * 24 * 60 * 60 * 1000
        });

        return res.status(200).json({
            success: true,
            data: user
        })
    } catch (error) {
        next(error)
    }
}

export const getMe = async (req: Request, res: Response, next: NextFunction) => {
    try {
        if (!req.user) {
            return res.status(404).json({
                status: 'error',
                statusCode: 404,
                message: "user not found"
            })
        }
        const id = req.user.id;
        const user = await service.findMyself(id)

        return res.status(200).json({
            success: true,
            data: user
        })
    } catch (error) {
        next(error)
    }
}