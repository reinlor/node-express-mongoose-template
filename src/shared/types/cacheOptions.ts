import { Request } from "express";

export interface CacheOptions {
    prefix: string;
    ttlSeconds: number;
    keyGenerator?: (req: Request) => string;
}
