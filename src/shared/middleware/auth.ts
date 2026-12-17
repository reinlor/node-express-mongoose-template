import jwt, { VerifyErrors, JwtPayload } from "jsonwebtoken";
import { env } from "@/config/env.js";
import { Request, Response, NextFunction } from "express";
import { AppError } from "./errorHandler";

const JWT_SECRET = env.JWT_SECRET;

const authentication = (req: Request, res: Response, next: NextFunction) => {
    const token = req.cookies?.token;
    if (!token) {
        throw new AppError("Token not found", 401)
    }

    jwt.verify(
        token,
        JWT_SECRET,
        (err: VerifyErrors | null, user: string | JwtPayload | undefined) => {
            if (err) {
                if (err.name === "TokenExpiredError") {
                    return next(new AppError("Token expired", 403));
                }
                return next(new AppError("Invalid Token", 403));
            }

            if (typeof user !== "object" || user === null || typeof user.id !== "string") {
                return next(new AppError("Invalid Token", 403));
            }

            req.user = user as UserPayload;
            return next();
        }
    );
};

export default authentication;