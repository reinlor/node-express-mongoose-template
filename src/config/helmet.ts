import helmet from "helmet";
import type { RequestHandler } from "express";
import { env } from "./env";

const isDev = env.NODE_ENV === "development";
function createHelmetMiddleware(isDevelopment = false): RequestHandler {
  return helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", "data:", "https:"],
        connectSrc: ["'self'"],
        fontSrc: ["'self'", "https:"],
        objectSrc: ["'none'"],
        upgradeInsecureRequests: isDevelopment ? null : [],
      },
    },
    referrerPolicy: {
      policy: "strict-origin-when-cross-origin",
    },
    crossOriginEmbedderPolicy: false,
  });
}


export const helmetConfig: RequestHandler = createHelmetMiddleware(isDev)