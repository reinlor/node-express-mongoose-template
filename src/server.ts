import "dotenv/config";
import app from "./app.js"
import { normalizePort, ApplicationLifecycle, logger } from "./utils"


const serverLogger = logger.child({ module: "ApplicationLifecycle" });

const lifecycle = new ApplicationLifecycle({
    onInitialize: () => {
        // if (!process.env.MONGODB_URI) {
        //     throw new Error('DATABASE_URL is missing!');
        // }
    },
    onStartup: async () => {
        // DB Connection
        // Redis Connection
    },
    onShutdown: async () => {
        // DB Connection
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