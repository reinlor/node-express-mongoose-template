import { model, Schema, Document } from "mongoose";
import { AuthInput } from "./auth.schema";
import { hashPassword } from "./auth.service";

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

authSchema.pre('save', async function () {
    if (!this.isModified('password')) return;
    this.password = await hashPassword(this.password);
})

export const Auth = model<IAuth>('Auth', authSchema);