import * as auth from "./auth.controller";
import { Router } from "express";
import authMiddleware from "@/shared/middleware/auth"
import { loginRateLimiter, registerRateLimiter, apiRateLimiter } from "@/shared/middleware/rateLimit";

const router: Router = Router();

router.post("/create", registerRateLimiter, auth.createAccount);
router.post("/login", loginRateLimiter, auth.loginAccount);
router.post("/logout", apiRateLimiter, authMiddleware, auth.logoutUser);
router.get("/me", apiRateLimiter, authMiddleware, auth.getMe);

export default router;