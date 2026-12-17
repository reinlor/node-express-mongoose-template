import * as auth from "./auth.controller";
import { Router } from "express";
import authMiddleware from "@/shared/middleware/auth"

const router: Router = Router();

router.post("/create", auth.createAccount);
router.post("/login", auth.loginAccount);
router.get("/me", authMiddleware, auth.getMe);

export default router;