import { Server } from "node:http";
import { logger } from "../../src/utils/logger";
// 1. Import the type only, so it doesn't execute the real file yet
import type { ApplicationLifecycle as AppLifecycleType } from "../../src/utils/lifecycle";

// 2. Create the mock logger methods
const mockLifecycleLogger = {
    info: jest.fn(),
    fatal: jest.fn(),
};

// 3. Spy on the REAL logger object's 'child' method BEFORE lifecycle is evaluated
jest.spyOn(logger, "child").mockReturnValue(mockLifecycleLogger as any);

describe("ApplicationLifecycle", () => {
    let hooks: {
        onInitialize: jest.Mock;
        onStartup: jest.Mock;
        onShutdown: jest.Mock;
    };
    let ApplicationLifecycle: typeof AppLifecycleType;
    let lifecycle: AppLifecycleType;
    let mockServer: Partial<Server>;
    let processHandlers: Record<string, Function>;

    beforeAll(async () => {
        // 4. Dynamically import the code ONLY AFTER the spy is registered.
        // When this evaluates, line 4 of lifecycle.ts will hit our spy instead of the real Pino child.
        const module = await import("../../src/utils/lifecycle");
        ApplicationLifecycle = module.ApplicationLifecycle;
    });

    beforeEach(() => {
        processHandlers = {};
        jest.spyOn(process, "on").mockImplementation((event: string | symbol, handler: Function) => {
            processHandlers[event.toString()] = handler;
            return process;
        });

        jest.spyOn(process, "exit").mockImplementation((code?: number | string | null | undefined) => {
            return undefined as never;
        });

        jest.spyOn(console, "error").mockImplementation(() => { });

        jest.useFakeTimers();

        // Clear mock logger state between tests
        mockLifecycleLogger.info.mockClear();
        mockLifecycleLogger.fatal.mockClear();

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
            expect(mockLifecycleLogger.info).toHaveBeenCalledWith("Application successfully booted.");
        });

        it("should exit with code 1 if booting fails", async () => {
            const mockError = new Error("Database connection failed");
            const startExpressServer = jest.fn().mockRejectedValue(mockError);

            await lifecycle.boot(startExpressServer);

            expect(mockLifecycleLogger.fatal).toHaveBeenCalledWith(
                { err: mockError }, 
                "Critical failure during application boot"
            );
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
            processHandlers["SIGTERM"]();

            expect(mockLifecycleLogger.info).toHaveBeenCalledWith("Shutdown sequence initiated via SIGTERM.");
            expect(mockServer.close).toHaveBeenCalledTimes(1);
            expect(mockLifecycleLogger.info).toHaveBeenCalledWith("HTTP server closed.");

            await jest.runAllTimersAsync();

            expect(hooks.onShutdown).toHaveBeenCalledTimes(1);
            expect(mockLifecycleLogger.info).toHaveBeenCalledWith("Cleanup completed successfully.");
            expect(process.exit).toHaveBeenCalledWith(0);
        });

        it("should handle shutdown on uncaughtException with exit code 1", async () => {
            const mockError = new Error("Something broke");
            processHandlers["uncaughtException"](mockError);

            expect(mockLifecycleLogger.fatal).toHaveBeenCalledWith(
                { err: mockError }, 
                "Uncaught Exception triggered shutdown"
            );

            await jest.runAllTimersAsync();

            expect(hooks.onShutdown).toHaveBeenCalledTimes(1);
            expect(process.exit).toHaveBeenCalledWith(1);
        });

        it("should only initiate shutdown sequence once", async () => {
            processHandlers["SIGINT"]();
            processHandlers["SIGTERM"]();

            await jest.runAllTimersAsync();

            expect(mockServer.close).toHaveBeenCalledTimes(1);
            expect(hooks.onShutdown).toHaveBeenCalledTimes(1);
        });

        it("should force exit with code 1 if onShutdown hook throws an error", async () => {
            const mockError = new Error("Cleanup failed");
            hooks.onShutdown.mockRejectedValueOnce(mockError);

            processHandlers["SIGTERM"]();
            await jest.runAllTimersAsync();

            expect(mockLifecycleLogger.fatal).toHaveBeenCalledWith(
                { err: mockError }, 
                "Error forced during shutdown cleanup"
            );
            expect(process.exit).toHaveBeenCalledWith(1);
        });
    });
});