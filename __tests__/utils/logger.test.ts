import { pino } from "pino";
import { Writable } from "node:stream";

describe("Logger Configuration", () => {
    let logOutput: Record<string, any>[];
    let stream: Writable;
    let testLogger: pino.Logger;

    beforeEach(() => {
        logOutput = [];

        stream = new Writable({
            write(chunk, encoding, callback) {
                logOutput.push(JSON.parse(chunk.toString()));
                callback();
            }
        });

        testLogger = pino({
            level: "info",
            redact: [
                "password", "token", "authorization", "cookie", "secret",
                "req.headers.authorization", "req.headers.cookie",
                "request.headers.authorization", "request.headers.cookie"
            ],
            serializers: {
                err: pino.stdSerializers.err,
            }
        }, stream);
    });

    describe("General Logging", () => {
        it("should output valid JSON with the correct log level and message", () => {
            testLogger.info("Application started");
            
            expect(logOutput).toHaveLength(1);
            expect(logOutput[0].msg).toBe("Application started");
            expect(logOutput[0].level).toBe(30); 
        });
    });

    describe("Redaction", () => {
        it("should redact sensitive fields at the root level", () => {
            testLogger.info({ 
                user: "admin", 
                password: "plaintext-password", 
                token: "jwt-123",
                status: "active" 
            }, "User login attempt");

            expect(logOutput[0].user).toBe("admin");
            expect(logOutput[0].status).toBe("active");
            expect(logOutput[0].password).toBe("[Redacted]");
            expect(logOutput[0].token).toBe("[Redacted]");
        });

        it("should redact sensitive fields nested inside objects", () => {
            testLogger.info({ 
                request: {
                    id: "req-1",
                    headers: {
                        authorization: "Bearer secret-token",
                        cookie: "session_id=12345"
                    }
                }
            }, "Incoming request");

            expect(logOutput[0].request.id).toBe("req-1");
            expect(logOutput[0].request.headers.authorization).toBe("[Redacted]");
            expect(logOutput[0].request.headers.cookie).toBe("[Redacted]");
        });
    });

    describe("Error Serialization", () => {
        it("should safely parse and format Error objects including stack traces", () => {
            const mockError = new Error("Database connection timeout");
            testLogger.error({ err: mockError }, "Critical failure");

            expect(logOutput[0].msg).toBe("Critical failure");
            expect(logOutput[0].level).toBe(50);
            
            expect(logOutput[0].err).toBeDefined();
            expect(logOutput[0].err.type).toBe("Error");
            expect(logOutput[0].err.message).toBe("Database connection timeout");
            expect(logOutput[0].err.stack).toContain("Error: Database connection timeout");
        });
    });

    describe("Child Loggers", () => {
        it("should attach persistent context to all logs emitted by the child", () => {
            const lifecycleLogger = testLogger.child({ module: "ApplicationLifecycle" });
            
            lifecycleLogger.info("HTTP server closed.");
            lifecycleLogger.warn("Cleanup taking longer than expected.");

            expect(logOutput).toHaveLength(2);
            
            expect(logOutput[0].module).toBe("ApplicationLifecycle");
            expect(logOutput[0].msg).toBe("HTTP server closed.");
            
            expect(logOutput[1].module).toBe("ApplicationLifecycle");
            expect(logOutput[1].msg).toBe("Cleanup taking longer than expected.");
            expect(logOutput[1].level).toBe(40);
        });
    });
});