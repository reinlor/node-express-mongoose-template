import argon2 from "argon2";
import { User, PasswordCompare } from "./auth.types";
import { Auth } from "./auth.model";
import { env } from "@/config/env";
import { Types } from "mongoose";
import jwt, { JwtPayload } from "jsonwebtoken"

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
    const validUser = jwt.verify(token, env.JWT_SECRET) as JwtPayload
    if (!validUser) throw new Error("Invalid Token")

    return validUser.id;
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
        // TODO: Custom errors will create later hehe 😏
        return
    }

    const newUser = await Auth.create({
        email: input.email,
        password: input.password
    })

    if (!newUser) {
        return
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
        // TODO: Custom errors will create later hehe 😏
        console.log("user not found")
        return
    }

    const verifyUser = await verifyPassword({
        plainPassword: input.password,
        hashedPassword: user.password
    })

    if (!verifyUser) {
        // TODO: Custom errors will create later hehe 😏
        console.log(input.password, " ", user.password)
        return
    }

    return {
        id: user._id,
        email: user.email
    }
}

// find my account service
export const findMyself = async (id: string) => {
    const user = await Auth.findById(id).select('_id email').lean();
    if (!user) return

    return user
}