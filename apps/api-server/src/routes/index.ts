import { Router, type IRouter } from "express";
import healthRouter from "./health";
import booksRouter from "./books";
import explanationsRouter from "./explanations";
import capturesRouter from "./captures";
import primersRouter from "./primers";
import cardsRouter from "./cards";
import recallRouter from "./recall";

const router: IRouter = Router();

router.use(healthRouter);
router.use(booksRouter);
router.use(capturesRouter);
router.use(primersRouter);
router.use(cardsRouter);
router.use(recallRouter);
router.use(explanationsRouter);

export default router;
