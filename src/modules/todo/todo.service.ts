import { Todo } from "./todo.model"
import { AppError } from "@/shared/middleware/errorHandler"
import { TodoList } from "./todo.types"
import { ApiSuccessResponse } from "@/shared/types/apiResponse";

export const createTodo = async (input: TodoList) => {
    const newTodo = await Todo.create({
        title: input.title,
        description: input.description
    })

    return <ApiSuccessResponse<TodoList>>{
        success: true,
        data: {
            title: newTodo.title,
            description: newTodo.description
        }
    }
}