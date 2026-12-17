import * as auth from "./auth.controller";
import { Router } from "express";

const router: Router = Router();

router.post("/create", auth.createAccount);
router.post("/login", auth.loginAccount);

export default router;