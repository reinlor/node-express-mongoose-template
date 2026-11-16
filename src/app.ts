import express, { Express } from 'express';
import cors from "cors";
import helmet from "helmet";
import pinoHttp from 'pino-http';
import { logger } from './shared/utils';

const app:Express = express()
app.use(pinoHttp({ logger }));
app.use(helmet())
app.use(
    cors({
        origin: process.env.CLIENT_URL || "http://localhost:3000",
        credentials: true,
    })
);
app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true, limit: "2mb" }));

export default app;