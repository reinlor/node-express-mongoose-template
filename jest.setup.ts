import { jest } from '@jest/globals';
(globalThis as any).jest = jest;

process.env.NODE_ENV = 'test';
process.env.LOG_LEVEL = 'silent';
process.env.JWT_SECRET = 'jest-only-secret-that-is-at-least-thirty-two-characters';
process.env.CLIENT_URL = 'http://localhost:5173';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/jest-only-db';
process.env.REDIS_URL = 'redis://localhost:6379';