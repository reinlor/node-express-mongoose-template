import "dotenv/config";
import { z } from "zod";

const isValidUri = (val: string, protocols: string[]): boolean => {
  try {
    const parsed = new URL(val);
    return protocols.includes(parsed.protocol);
  } catch {
    return false;
  }
};

const envSchema = z
  .object({
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),

    PORT: z.coerce
      .number()
      .int()
      .min(1, "PORT must be >= 1")
      .max(65535, "PORT must be <= 65535")
      .default(3000),

    CLIENT_URL: z
      .string({ error: "CLIENT_URL is required" })
      .min(1, "CLIENT_URL cannot be empty")
      .transform((val) =>
        val
          .split(",")
          .map((origin) => origin.trim().replace(/\/+$/, ""))
          .filter(Boolean)
      )
      .pipe(
        z
          .array(z.string().url("Each CLIENT_URL entry must be a valid URL"))
          .min(1, "At least one CLIENT_URL must be provided")
      ),

    LOG_LEVEL: z
      .enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"])
      .optional(),

    MONGODB_URI: z
      .string({ error: "MONGODB_URI is required" })
      .min(1, "MONGODB_URI cannot be empty")
      .refine((val) => isValidUri(val, ["mongodb:", "mongodb+srv:"]), {
        message: "MONGODB_URI must start with mongodb:// or mongodb+srv://",
      }),

    REDIS_URL: z
      .string({ error: "REDIS_URL is required" })
      .min(1, "REDIS_URL cannot be empty")
      .refine((val) => isValidUri(val, ["redis:", "rediss:"]), {
        message: "REDIS_URL must start with redis:// or rediss://",
      }),
  })
  .superRefine((data, ctx) => {
    if (data.NODE_ENV === "production") {
      // Enforce HTTPS on all client origins in production
      for (const origin of data.CLIENT_URL) {
        if (!origin.startsWith("https://")) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["CLIENT_URL"],
            message: `Production CLIENT_URL must use https:// (found: ${origin})`,
          });
        }
      }

      // Enforce TLS (rediss://) for Redis in production unless using internal private networking
      // Remove this block if your Redis runs inside an isolated VPC/Docker network
      if (data.REDIS_URL.startsWith("redis://") && !data.REDIS_URL.includes(".internal")) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["REDIS_URL"],
          message: "Production REDIS_URL should use TLS (rediss://)",
        });
      }
    }
  });

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error("❌ Invalid environment configuration:");
  for (const issue of parsed.error.issues) {
    console.error(`  - ${issue.path.join(".")}: ${issue.message}`);
  }
  process.exit(1);
}

const resolvedLogLevel =
  parsed.data.LOG_LEVEL ??
  (parsed.data.NODE_ENV === "production"
    ? "info"
    : parsed.data.NODE_ENV === "test"
      ? "silent"
      : "debug");

export const env = Object.freeze({
  ...parsed.data,
  LOG_LEVEL: resolvedLogLevel,
  isDevelopment: parsed.data.NODE_ENV === "development",
  isProduction: parsed.data.NODE_ENV === "production",
  isTest: parsed.data.NODE_ENV === "test",
});

export type Env = typeof env;
