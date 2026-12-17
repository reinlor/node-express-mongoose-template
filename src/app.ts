import express, { Express } from 'express';
import { corsConfig } from "./config/cors";
import { helmetConfig } from "./config/helmet";
import pinoHttp from 'pino-http';
import { logger } from './shared/utils';
import cookieParser from 'cookie-parser';
import { errorHandler, AppError } from './shared/middleware/errorHandler';
import routes from "@/routes/index"

const app: Express = express()
app.use(pinoHttp({ logger }));
app.use(helmetConfig)
app.use(corsConfig);
app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true, limit: "2mb" }));
app.use(cookieParser());

app.use("/api", routes);

app.use((req, _res, next) => {
    next(new AppError(`Route ${req.method} ${req.originalUrl} not found`, 404));
});

app.use(errorHandler);

export default app;