import { z } from "zod";

export const todoSchema = z.object({
    title: z
        .string()
        .min(3, "Title must atleast 3 words minimum")
        .max(150, "Title must not exceed 150 words"),
        
    description: z
        .string()
        .min(3, "Description must atleast 3 words minimum")
        .max(250, "Description must not exceed 250 words"),
})

export type TodoInput = z.infer<typeof todoSchema>