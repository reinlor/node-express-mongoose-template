import cors, { type CorsOptions } from "cors";
import type { RequestHandler } from "express";
import { env } from "./env";

const allowedOrigins: string[] = [
    "http://localhost:5173",
    "http://localhost:3000",
    ...env.CLIENT_URL
]

function createCorsMiddleware(allowedOrigins: string[]): RequestHandler {
  const options: CorsOptions = {
    origin: (origin, callback) => {
      if (!origin) {
        return callback(null, true);
      }

      if (allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      return callback(new Error(`Origin ${origin} not allowed by CORS`));
    },
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Requested-With"],
    credentials: true,
    maxAge: 86400,
  };

  return cors(options);
}


export const corsConfig: RequestHandler = createCorsMiddleware(allowedOrigins);