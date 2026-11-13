import pino from "pino";

export const logger = pino({
    level: process.env.LOG_LEVEL || "info",
    redact: ["password", "token", "authorization", "cookie", "secret"],
    serializers: {
        err: pino.stdSerializers.err, 
    }
});