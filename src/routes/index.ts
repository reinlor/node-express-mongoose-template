import { Router } from "express"
import authRoute from "@/modules/auth/auth.routes"

const router: Router = Router();

router.use("/auth", authRoute)

export default router