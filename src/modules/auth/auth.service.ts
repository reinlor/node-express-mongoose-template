import argon2 from "argon2";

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