import { Todo } from "./todo.model"
import { AppError } from "@/shared/middleware/errorHandler"
import { TodoList, TodoInput } from "./todo.types"
import { ApiSuccessResponse } from "@/shared/types/apiResponse";

export const createTodo = async (input: TodoInput) => {
    const newTodo = await Todo.create({
        title: input.title,
        description: input.description
    })

    return <ApiSuccessResponse<TodoInput>>{
        success: true,
        data: {
            title: newTodo.title,
            description: newTodo.description
        }
    }
}

export const getAllTodo = async () => {
    const todos = await Todo.find()

    return <ApiSuccessResponse<TodoList>>{
        success: true,
        data: todos
    }
}