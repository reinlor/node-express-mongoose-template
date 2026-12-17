import { Request, Response, NextFunction } from "express";
import { Auth } from "./auth.model";
import { authSchema } from "./auth.schema";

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

        const existingAccount = await Auth.findOne({ email });
        if (existingAccount) {
            res.status(409).json({
                message: "User already exists!"
            })
        }

        const newUser = await Auth.create({
            email,
            password
        })
        return res.status(201).json({
            success: true,
            data: {
                email: newUser.email,
                createdAt: newUser.createdAt,
            }
        })
    } catch (error) {
        next(error)
    }
}