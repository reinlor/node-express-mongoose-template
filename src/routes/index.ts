import { Router } from "express"

import { cacheResponse } from "@/shared/middleware/cache";
import { apiRateLimiter } from "@/shared/middleware/rateLimit";
import authentication from "@/shared/middleware/auth";

import authRoute from "@/modules/auth/auth.routes";
import healthRoute from "@/modules/health/health.route";
import todoRoute from "@/modules/todo/todo.route";

const router: Router = Router();

router.use("/health", healthRoute)
router.use("/auth", authRoute)
router.use(
    "/todo",
    apiRateLimiter,
    authentication,
    cacheResponse({
        prefix: "todo",
        ttlSeconds: 60,
    }),
    todoRoute
)

export default router