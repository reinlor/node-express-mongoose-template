export interface User {
    email: string;
    password: string;
}

export interface PasswordCompare {
    plainPassword: string;
    hashedPassword: string;
}