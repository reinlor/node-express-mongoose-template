import "dotenv/config";
import app from "./app.js"
import { normalizePort, ApplicationLifecycle } from "./utils"

const PORT = normalizePort(process.env.PORT)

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
    const port = process.env.PORT || 5000;
    return app.listen(port, () => {
        console.log(`Server listening on port ${port}`);
    });
});