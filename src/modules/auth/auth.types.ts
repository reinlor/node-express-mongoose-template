import { Types } from "mongoose";

export interface User {
    email: string;
    password: string;
}

export interface PasswordCompare {
    plainPassword: string;
    hashedPassword: string;
}

export type Payload = Omit<User, "password"> & {
    id: Types.ObjectId;
    createdAt?: Date;
};
