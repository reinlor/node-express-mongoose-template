import { Request, Response, NextFunction } from "express";
import { Auth } from "./auth.model";

export const createAccount = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { email, password } = req.body;

        if(!email && !password) {
            res.status(501).json({
                message: "Missing email or password!"
            })
        }

        const existingAccount = await Auth.findOne({ email });
        if(existingAccount){
            res.status(501).json({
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