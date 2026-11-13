import { Server } from "node:http"

interface LifecycleHooks {
    onInitialize?: () => Promise<void> | void;
    onStartup?: () => Promise<void> | void;
    onShutdown?: () => Promise<void> | void;
}

export class ApplicationLifecycle {
    private server?: Server;
    private hooks: LifecycleHooks;
    private isShuttingDown = false;

    constructor(hooks: LifecycleHooks) {
        this.hooks = hooks;
    }

    public init(): void {
        if (this.hooks.onInitialize) {
            this.hooks.onInitialize();
        }

        process.on('SIGTERM', () => this.handleShutdown('SIGTERM'));
        process.on('SIGINT', () => this.handleShutdown('SIGINT'));

        process.on('uncaughtException', (error) => {
            console.error('Uncaught Exception:', error);
            this.handleShutdown('uncaughtException', 1);
        });

        process.on('unhandledRejection', (reason) => {
            console.error('Unhandled Rejection at Promise:', reason);
            this.handleShutdown('unhandledRejection', 1);
        });
    }

    public async boot(startExpressServer: () => Promise<Server>): Promise<void> {
        try {
            if (this.hooks.onStartup) {
                await this.hooks.onStartup();
            }
            this.server = await startExpressServer();
            console.log('Application successfully booted.');
        } catch (error) {
            const errorName = error instanceof Error ? error.name : "Failed to start" 
            console.error('Critical failure during application boot:', errorName);
            process.exit(1);
        }
    }

    private async handleShutdown(signal: string, exitCode = 0): Promise<void> {
        if (this.isShuttingDown) return;
        this.isShuttingDown = true;

        console.log(`Shutdown sequence initiated via ${signal}.`);

        if (this.server) {
            this.server.close(() => {
                console.log('HTTP server closed.');
            });
        }

        setTimeout(async () => {
            try {
                if (this.hooks.onShutdown) {
                    await this.hooks.onShutdown();
                }
                console.log('Cleanup completed successfully.');
                process.exit(exitCode);
            } catch (error) {
                const errorName = error instanceof Error ? error.name : "Failed to close" 
                console.error('Error forced during shutdown cleanup:', errorName);
                process.exit(1);
            }
        }, 1000).unref();
    }
}