import * as controller from "./health.controller";
import { Router } from "express";

const router: Router = Router();

router.get("/", controller.readiness);

export default router;