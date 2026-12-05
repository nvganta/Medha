import express, { type Express, type ErrorRequestHandler } from "express";
import cors from "cors";
import pinoHttp from "pino-http";
import router from "./routes";
import { logger } from "./lib/logger";

const app: Express = express();

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);
app.use(cors());
// Photo bytes are transient vision inputs, never persisted files. Give only
// this bounded OCR endpoint the larger body budget, not the rest of the API.
app.use("/api/captures/:id/extract", express.json({ limit: "18mb" }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use("/api", router);

const bodyError: ErrorRequestHandler = (error, _req, res, next) => {
  if (error?.type === "entity.too.large") {
    res.status(413).json({ error: "These photos are too large. Choose fewer photos or smaller JPEGs." }); return;
  }
  if (error?.type === "entity.parse.failed") {
    res.status(400).json({ error: "The request could not be read. Please try again." }); return;
  }
  next(error);
};
app.use(bodyError);

export default app;
