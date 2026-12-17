import argon2 from "argon2";
import { User, PasswordCompare } from "./auth.types";
import { Auth } from "./auth.model";
import { env } from "@/config/env";
import { Types } from "mongoose";
import jwt from "jsonwebtoken"
import { AppError } from "@/shared/middleware/errorHandler";

// hash password
export const hashPassword = async (
    plainPassword: string
): Promise<string> => {
    return await argon2.hash(plainPassword, {
        type: argon2.argon2id,
        memoryCost: 19456,
        timeCost: 2,
        parallelism: 1,
    });
}

// token generation
export const generateToken = (id: Types.ObjectId | string): string => {
    return jwt.sign({ id }, env.JWT_SECRET, { expiresIn: '7d' });
}

// verify token
export const verifyToken = (token: string): string => {
    try {
        const validUser = jwt.verify(token, env.JWT_SECRET);
        if (
            typeof validUser !== "object" ||
            validUser === null ||
            typeof validUser.id !== "string" ||
            !validUser.id
        ) {
            throw new AppError("Invalid Token", 403);
        }

        return validUser.id;
    } catch (error) {
        if (error instanceof AppError) throw error;
        if (error instanceof Error) {
            if (error.name === "TokenExpiredError") {
                throw new AppError("Token expired", 403);
            }
            if (error.name === "JsonWebTokenError" || error.name === "NotBeforeError") {
                throw new AppError("Invalid Token", 403);
            }
        }
        throw error;
    }
}

// verify password
export const verifyPassword = async (pd: PasswordCompare) => {
    if (!pd.plainPassword || !pd.hashedPassword) return false;
    try {
        return await argon2.verify(pd.hashedPassword, pd.plainPassword);
    } catch {
        return false;
    }
}

// account creation service
export const createUser = async (input: User) => {
    const normalizedEmail = input.email.trim().toLowerCase();
    const userExists = await Auth.exists({ email: normalizedEmail });
    if (userExists) {
        throw new AppError("User already exists", 400)
    }

    let newUser;
    try {
        newUser = await Auth.create({
            email: input.email,
            password: input.password
        });
    } catch (error) {
        if (
            typeof error === "object" &&
            error !== null &&
            "code" in error &&
            error.code === 11000
        ) {
            throw new AppError("Email already exists", 409);
        }
        throw error;
    }

    return {
        id: newUser._id,
        email: newUser.email,
        createdAt: newUser.createdAt
    };
}

// account login service
export const loginUser = async (input: User) => {
    const normalizedEmail = input.email.trim().toLowerCase();
    const user = await Auth.findOne({ email: normalizedEmail }).select("+password");
    if (!user) {
        throw new AppError("Invalid email or password", 401)
    }

    const verifyUser = await verifyPassword({
        plainPassword: input.password,
        hashedPassword: user.password
    })

    if (!verifyUser) {
        throw new AppError("Invalid email or password", 401)
    }

    return {
        id: user._id,
        email: user.email
    }
}

// find my account service
export const findMyself = async (id: string) => {
    const user = await Auth.findById(id).select('_id email').lean();
    if (!user) throw new AppError("User can't be fetched", 400)

    return {
        id: user._id,
        email: user.email
    }
}