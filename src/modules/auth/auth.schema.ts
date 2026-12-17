import { z } from "zod";

export const authSchema = z.object({
    email: z
        .email('Invalid email address')
        .trim()
        .toLowerCase(),

    password: z
        .string()
        .min(8, 'Must be at least 8 characters')
        .max(128, 'Password must be at most 128 characters')
        .regex(/[A-Z]/, 'Must contain at least one uppercase letter')
        .regex(/[a-z]/, 'Must contain at least one lowercase letter')
        .regex(/[0-9]/, 'Must contain at least one number')
})

export type AuthInput = z.infer<typeof authSchema>;