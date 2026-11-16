export const sanitizedError =
    (error: unknown, message: string = "An error has Occured") => {
        if (error instanceof Error) {
            return {
                name: error.name,
                message,
            };
        }

        return {
            message: 'Unknown error',
        };
    }