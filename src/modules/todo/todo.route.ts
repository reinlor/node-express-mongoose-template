import { Router } from "express";
import * as controller from "./todo.controller";

const router: Router = Router();

router.post('/create', controller.createTodo);

export default router;