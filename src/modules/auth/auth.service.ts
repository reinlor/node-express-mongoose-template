import argon2 from "argon2";
import mongoose from "mongoose";
import { User } from "./auth.types";
import { Auth } from "./auth.model";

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