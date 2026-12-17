import { Router } from "express";
import * as controller from "./todo.controller";

const router: Router = Router();

router.post('/create', controller.createTodo);
router.get('/getAll', controller.getAllTodo);

export default router;