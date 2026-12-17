import { Router } from "express"
import authRoute from "@/modules/auth/auth.routes"
import healthRoute from "@/modules/health/health.route"

const router: Router = Router();

router.use("/auth", authRoute)
router.use("/health", healthRoute)

export default router