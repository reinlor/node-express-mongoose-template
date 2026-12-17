import { model, Schema, Document } from "mongoose";
import { AuthInput } from "./auth.schema";

export interface IAuth extends AuthInput, Document {
    createdAt: Date;
    updatedAt: Date;
}

const authSchema = new Schema<IAuth>({
    email: {
        type: String,
        required: true,
        unique: true,
        trim: true,
        lowercase: true,
    },
    password: {
        type: String,
        required: true,
        select: false,
    }
}, { timestamps: true })

export const Auth = model<IAuth>('Auth', authSchema);