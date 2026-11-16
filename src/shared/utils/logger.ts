import pino from "pino";

export const logger = pino({
    level: process.env.LOG_LEVEL || "info",
    redact: [
        "password", "token", "authorization", "cookie", "secret",
        "req.headers.authorization", "req.headers.cookie",
        "request.headers.authorization", "request.headers.cookie"
    ],
    serializers: {
        err: pino.stdSerializers.err, 
    }
});