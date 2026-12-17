import { Router } from "express"

import authRoute from "@/modules/auth/auth.routes";
import healthRoute from "@/modules/health/health.route";
import todoRoute from "@/modules/todo/todo.route";

const router: Router = Router();

router.use("/health", healthRoute)
router.use("/auth", authRoute)
router.use("/todo", todoRoute)

export default router