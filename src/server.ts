import "dotenv/config";
import app from "./app.js"
import { connectDB, disconnectDB } from './config/db';
import { normalizePort, ApplicationLifecycle, logger } from "./shared/utils/index.js"


const serverLogger = logger.child({ module: "ApplicationLifecycle" });

const lifecycle = new ApplicationLifecycle({
    onInitialize: () => {
        // if (!process.env.MONGODB_URI) {
        //     throw new Error('DATABASE_URL is missing!');
        // }
    },
    onStartup: async () => {
        connectDB();
        // Redis Connection
    },
    onShutdown: async () => {
        disconnectDB();
        // Redis Connection
    }
});

lifecycle.init();

lifecycle.boot(async () => {
    const port = normalizePort(process.env.PORT);
    return app.listen(port, () => {
        serverLogger.info(`Server listening on port ${port}`);
    });
});