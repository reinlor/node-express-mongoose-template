import { JwtPayload } from "jsonwebtoken";

declare global {
    interface UserPayload extends JwtPayload {
        id: string;
    }

    namespace Express {
        interface Request {
            user?: UserPayload;
        }
    }
}

export { };