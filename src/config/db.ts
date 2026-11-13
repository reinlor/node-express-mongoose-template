import mongoose from 'mongoose';
import { logger } from '../utils';

interface CachedConnection {
    conn: typeof mongoose | null;
    promise: Promise<typeof mongoose> | null;
}

declare global {
    var mongooseCache: CachedConnection | undefined;
    var mongooseListenersRegistered: boolean | undefined;
}

const cached: CachedConnection =
    globalThis.mongooseCache ?? { conn: null, promise: null };

globalThis.mongooseCache = cached;

const MONGODB_URI_ERROR =
    'Please define the MONGODB_URI environment variable inside your environment configuration.';

export async function connectDB(): Promise<typeof mongoose> {
    if (cached.conn) {
        return cached.conn;
    }

    const mongoUri = process.env.MONGODB_URI?.trim();

    if (!mongoUri) {
        throw new Error(MONGODB_URI_ERROR);
    }

    if (!cached.promise) {
        const options = {
            bufferCommands: false,
            maxPoolSize: 10,
            serverSelectionTimeoutMS: 30_000,
            socketTimeoutMS: 0,
            autoIndex: process.env.NODE_ENV !== 'production',
        };

        cached.promise = mongoose
            .connect(mongoUri, options)
            .then((mongooseInstance) => {
                cached.conn = mongooseInstance;

                logger.info(
                    { host: mongooseInstance.connection.host },
                    'Database connected successfully',
                );

                return mongooseInstance;
            })
            .catch((error: unknown) => {
                cached.conn = null;
                cached.promise = null;

                logger.error(
                    { err: error },
                    'Database connection error',
                );

                throw error;
            });
    }

    return cached.promise;
}

export function isDbDisconnected(): boolean {
    const state = mongoose.connection.readyState;

    return state === 0 || state === 3;
}

export function isDbConnected(): boolean {
    return mongoose.connection.readyState === 1;
}

export async function disconnectDB(): Promise<void> {
    const pendingConnection = cached.promise;

    if (pendingConnection) {
        try {
            await pendingConnection;
        } catch {

        }
    }

    if (mongoose.connection.readyState === 0) {
        cached.conn = null;
        cached.promise = null;

        return;
    }

    try {
        await mongoose.disconnect();

        cached.conn = null;
        cached.promise = null;

        logger.info('Database disconnected successfully');
    } catch (error) {
        logger.error(
            { err: error },
            'Database disconnection error',
        );

        throw error;
    }
}

if (!globalThis.mongooseListenersRegistered) {
    mongoose.connection.on('connected', () => {
        logger.info('Mongoose connected to DB event fired');
    });

    mongoose.connection.on('error', (error: unknown) => {
        logger.error(
            { err: error },
            'Mongoose connection error event',
        );
    });

    mongoose.connection.on('disconnected', () => {
        logger.warn('Mongoose lost connection event');
    });

    mongoose.connection.on('reconnected', () => {
        logger.info('Mongoose reconnected to DB');
    });

    globalThis.mongooseListenersRegistered = true;
}