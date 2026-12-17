import { model, Schema, Document } from "mongoose";
import { TodoInput } from "./todo.schema";

export interface ITodo extends TodoInput, Document {
    createdAt: Date;
    updatedAt: Date;
}

const todoSchema = new Schema<ITodo>({
    title: {
        type: String,
        required: true,
        trim: true,
    },
    description: {
        type: String,
        required: true,
        select: false,
        trim: true,
    }
}, { timestamps: true })

export const Todo = model<ITodo>('Todo', todoSchema);