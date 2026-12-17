import pino from "pino";
import { env } from "@/config/env"

export const logger = pino({
    level: env.LOG_LEVEL || "info",
    redact: [
        "password", "token", "authorization", "cookie", "secret",
        "req.headers.authorization", "req.headers.cookie",
        "request.headers.authorization", "request.headers.cookie"
    ],
    serializers: {
        err: pino.stdSerializers.err,
    }
});