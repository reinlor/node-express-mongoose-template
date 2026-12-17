export type ErrorCode =
    | "BAD_REQUEST"
    | "UNAUTHORIZED"
    | "FORBIDDEN"
    | "NOT_FOUND"
    | "CONFLICT"
    | "UNPROCESSABLE"
    | "TOO_MANY_REQUESTS"
    | "INTERNAL_ERROR"
    | "BAD_GATEWAY"
    | "SERVICE_UNAVAILABLE"
    | "GATEWAY_TIMEOUT"

export interface ApiSuccessResponse<T> {
    success: true;
    data: T;
}

export interface ApiErrorResponse {
    success: false,
    error: {
        code: ErrorCode,
        message: string
    }
}

export type ApiResponse<T> =
    | ApiSuccessResponse<T>
    | ApiErrorResponse