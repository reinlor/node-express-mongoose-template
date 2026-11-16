import { Server } from "node:http"
import { logger } from "./logger";

const lifecycleLogger = logger.child({ module: "ApplicationLifecycle" });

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
            lifecycleLogger.fatal({ err: error }, 'Uncaught Exception triggered shutdown');
            this.handleShutdown('uncaughtException', 1);
        });

        process.on('unhandledRejection', (reason) => {
            lifecycleLogger.fatal({ err: reason }, 'Unhandled Rejection triggered shutdown');
            this.handleShutdown('unhandledRejection', 1);
        });
    }

    public async boot(startExpressServer: () => Promise<Server>): Promise<void> {
        try {
            if (this.hooks.onStartup) {
                await this.hooks.onStartup();
            }
            this.server = await startExpressServer();
            lifecycleLogger.info('Application successfully booted.');
        } catch (error) {
            lifecycleLogger.fatal({ err: error }, 'Critical failure during application boot');
            process.exit(1);
        }
    }

    private async handleShutdown(signal: string, exitCode = 0): Promise<void> {
        if (this.isShuttingDown) return;
        this.isShuttingDown = true;

        lifecycleLogger.info(`Shutdown sequence initiated via ${signal}.`);

        setTimeout(() => {
            lifecycleLogger.fatal('Graceful shutdown timed out. Forcing process exit.');
            process.exit(1);
        }, 10000).unref();

        const executeCleanupAndExit = async () => {
            try {
                if (this.hooks.onShutdown) {
                    await this.hooks.onShutdown();
                }
                lifecycleLogger.info('Cleanup completed successfully.');
                process.exit(exitCode);
            } catch (error) {
                lifecycleLogger.fatal({ err: error }, 'Error forced during shutdown cleanup');
                process.exit(1);
            }
        };

        if (this.server) {
            this.server.close((err) => {
                if (err) {
                    lifecycleLogger.error({ err }, 'Error while closing HTTP server.');
                } else {
                    lifecycleLogger.info('HTTP server closed.');
                }
                executeCleanupAndExit();
            });
        } else {
            executeCleanupAndExit();
        }
    }
}