import { Server } from "node:http";
import { ApplicationLifecycle } from "../../src/utils/lifecycle";

describe("ApplicationLifecycle", () => {
    let hooks: {
        onInitialize: jest.Mock;
        onStartup: jest.Mock;
        onShutdown: jest.Mock;
    };
    let lifecycle: ApplicationLifecycle;
    let mockServer: Partial<Server>;
    let processHandlers: Record<string, Function>;

    beforeEach(() => {
        processHandlers = {};
        jest.spyOn(process, "on").mockImplementation((event: string | symbol, handler: Function) => {
            processHandlers[event.toString()] = handler;
            return process;
        });

        jest.spyOn(process, "exit").mockImplementation((code?: number | string | null | undefined) => {
            return undefined as never;
        });

        jest.spyOn(console, "log").mockImplementation(() => { });
        jest.spyOn(console, "error").mockImplementation(() => { });

        jest.useFakeTimers();

        hooks = {
            onInitialize: jest.fn(),
            onStartup: jest.fn(),
            onShutdown: jest.fn(),
        };

        mockServer = {
            close: jest.fn((callback?: (err?: Error) => void) => {
                if (callback) callback();
                return mockServer as Server;
            }),
        };

        lifecycle = new ApplicationLifecycle(hooks);
    });

    afterEach(() => {
        jest.restoreAllMocks();
        jest.useRealTimers();
    });

    describe("init()", () => {
        it("should call onInitialize hook if provided", () => {
            lifecycle.init();
            expect(hooks.onInitialize).toHaveBeenCalledTimes(1);
        });

        it("should register process event listeners", () => {
            lifecycle.init();
            expect(processHandlers).toHaveProperty("SIGTERM");
            expect(processHandlers).toHaveProperty("SIGINT");
            expect(processHandlers).toHaveProperty("uncaughtException");
            expect(processHandlers).toHaveProperty("unhandledRejection");
        });
    });

    describe("boot()", () => {
        it("should successfully boot the application", async () => {
            const startExpressServer = jest.fn().mockResolvedValue(mockServer);

            await lifecycle.boot(startExpressServer);

            expect(hooks.onStartup).toHaveBeenCalledTimes(1);
            expect(startExpressServer).toHaveBeenCalledTimes(1);
            expect(console.log).toHaveBeenCalledWith("Application successfully booted.");
        });

        it("should exit with code 1 if booting fails", async () => {
            const startExpressServer = jest.fn().mockRejectedValue(new Error("Database connection failed"));

            await lifecycle.boot(startExpressServer);

            expect(console.error).toHaveBeenCalledWith("Critical failure during application boot:", "Error");
            expect(process.exit).toHaveBeenCalledWith(1);
        });
    });

    describe("handleShutdown() via process signals", () => {
        beforeEach(async () => {
            lifecycle.init();
            const startExpressServer = jest.fn().mockResolvedValue(mockServer);
            await lifecycle.boot(startExpressServer);
        });

        it("should handle graceful shutdown on SIGTERM", async () => {
            // Trigger the captured SIGTERM handler
            processHandlers["SIGTERM"]();

            expect(console.log).toHaveBeenCalledWith("Shutdown sequence initiated via SIGTERM.");
            expect(mockServer.close).toHaveBeenCalledTimes(1);
            expect(console.log).toHaveBeenCalledWith("HTTP server closed.");

            // Fast-forward the 1000ms timeout
            await jest.runAllTimersAsync();

            expect(hooks.onShutdown).toHaveBeenCalledTimes(1);
            expect(console.log).toHaveBeenCalledWith("Cleanup completed successfully.");
            expect(process.exit).toHaveBeenCalledWith(0);
        });

        it("should handle shutdown on uncaughtException with exit code 1", async () => {
            const mockError = new Error("Something broke");
            processHandlers["uncaughtException"](mockError);

            expect(console.error).toHaveBeenCalledWith("Uncaught Exception:", mockError);

            await jest.runAllTimersAsync();

            expect(hooks.onShutdown).toHaveBeenCalledTimes(1);
            expect(process.exit).toHaveBeenCalledWith(1);
        });

        it("should only initiate shutdown sequence once", async () => {
            processHandlers["SIGINT"]();
            processHandlers["SIGTERM"]();

            await jest.runAllTimersAsync();

            // Server close should only be called once
            expect(mockServer.close).toHaveBeenCalledTimes(1);
            expect(hooks.onShutdown).toHaveBeenCalledTimes(1);
        });

        it("should force exit with code 1 if onShutdown hook throws an error", async () => {
            hooks.onShutdown.mockRejectedValueOnce(new Error("Cleanup failed"));

            processHandlers["SIGTERM"]();
            await jest.runAllTimersAsync();

            expect(console.error).toHaveBeenCalledWith("Error forced during shutdown cleanup:", "Error");
            expect(process.exit).toHaveBeenCalledWith(1);
        });
    });
});