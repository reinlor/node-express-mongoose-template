import * as auth from "./auth.controller";
import { Router } from "express";

const router: Router = Router();

router.post("/create", auth.createAccount)

export default router;