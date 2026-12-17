import { Request, Response, NextFunction } from "express";
import * as service from "./todo.service"
import { todoSchema } from "./todo.schema";
import { AppError } from "@/shared/middleware/errorHandler";
import { invalidateCache } from "@/shared/middleware/cache";

export const createTodo = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const validation = todoSchema.safeParse(req.body);
        if (!validation.success) {
            throw new AppError("Validation Failed", 400)
        }

        const { title, description } = validation.data;
        const todo = await service.createTodo({ title, description })
        await invalidateCache("todo:*");

        return res.status(201).json(todo)
    } catch (error) {
        next(error)
    }
}

export const getAllTodo = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const todoLists = await service.getAllTodo();

        return res.status(200).json(todoLists)
    } catch (error) {
        next(error)
    }
}