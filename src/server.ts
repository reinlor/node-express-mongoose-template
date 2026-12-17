import { env } from "./config/env"
import app from "./app.js"
import { connectDB, disconnectDB } from './config/db';
import { connectRedis, disconnectRedis } from "./config/redis"
import { ApplicationLifecycle, logger, sanitizedError } from "./shared/utils/index.js"


const serverLogger = logger.child({ module: "Server" });

const lifecycle = new ApplicationLifecycle({
    onInitialize: () => {
        if (!env.MONGODB_URI) {
            throw new Error('DATABASE_URL is missing!');
        }

        if (!env.REDIS_URL) {
            throw new Error('REDIS_URL is missing!');
        }
    },
    onStartup: async () => {
        connectDB();
        void connectRedis().catch((error: unknown) => {
            serverLogger.warn(
                { err: sanitizedError(error) },
                "Redis unavailable at startup; rate limiting and caching will fail open"
            );
        });
    },
    onShutdown: async () => {
        disconnectDB();
        disconnectRedis();
    }
});

lifecycle.init();

lifecycle.boot(async () => {
    const port = env.PORT;
    return app.listen(port, () => {
        serverLogger.info(`Server listening on port ${port}`);
    });
});