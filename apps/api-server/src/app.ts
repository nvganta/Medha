import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import express, { type Express, type ErrorRequestHandler } from "express";
import cors from "cors";
import pinoHttp from "pino-http";
import router from "./routes";
import { logger } from "./lib/logger";
import { loadShareCard } from "./routes/cards";
import { bookPreview } from "./routes/books";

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
app.use("/api/books/:id/cover", express.json({ limit: "4mb" }));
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

// In production one service serves both the API and the built web app.
const webDir = process.env.WEB_DIST ?? path.resolve(import.meta.dirname, "../../medha/dist/public");
if (existsSync(path.join(webDir, "index.html"))) {
  const indexHtml = readFileSync(path.join(webDir, "index.html"), "utf8");
  const escape = (text: string) => text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
  app.set("trust proxy", true);
  app.use(express.static(webDir, { index: false, maxAge: "1h" }));
  // Shared card links get their own preview (title, takeaway, illustration) in chat apps.
  app.get("/card/:id", async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      const card = Number.isSafeInteger(id) && id > 0 ? await loadShareCard(id) : null;
      if (!card) { next(); return; }
      const origin = `${req.protocol}://${req.get("host")}`;
      const title = escape(`${card.chapterTitle} · ${card.bookTitle} — Medha`);
      const description = escape(card.takeaway);
      const image = card.hasCover ? `<meta property="og:image" content="${origin}/api/books/${card.bookId}/cover" />` : "";
      res.type("html").send(indexHtml
        .replace(/<title>[^<]*<\/title>/, `<title>${title}</title>`)
        .replace(/<meta (name|property)="(description|og:title|og:description|twitter:title|twitter:description)"[^>]*>\s*/g, "")
        .replace("</head>", `<meta property="og:title" content="${title}" /><meta property="og:description" content="${description}" /><meta name="description" content="${description}" /><meta name="twitter:title" content="${title}" /><meta name="twitter:description" content="${description}" />${image}</head>`));
    } catch { next(); }
  });
  app.get("/books/:id/card", async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      const book = Number.isSafeInteger(id) && id > 0 ? await bookPreview(id) : null;
      if (!book) { next(); return; }
      const origin = `${req.protocol}://${req.get("host")}`;
      const title = escape(`${book.title}${book.author ? ` by ${book.author}` : ""} — Medha`);
      const bits = [
        book.rating ? `Rated ${book.rating} out of 5` : "",
        book.daysReading ? `${book.daysReading} ${book.daysReading === 1 ? "day" : "days"} of reading` : "",
        book.lockedCount ? `${book.lockedCount} ideas locked in` : "",
      ].filter(Boolean);
      const description = escape(bits.join(". ") || "A reading route on Medha.");
      const image = book.hasCover ? `<meta property="og:image" content="${origin}/api/books/${book.id}/cover" />` : "";
      res.type("html").send(indexHtml
        .replace(/<title>[^<]*<\/title>/, `<title>${title}</title>`)
        .replace(/<meta (name|property)="(description|og:title|og:description|twitter:title|twitter:description)"[^>]*>\s*/g, "")
        .replace("</head>", `<meta property="og:title" content="${title}" /><meta property="og:description" content="${description}" /><meta name="description" content="${description}" /><meta name="twitter:title" content="${title}" /><meta name="twitter:description" content="${description}" />${image}</head>`));
    } catch { next(); }
  });
  app.use((req, res, next) => {
    if (req.method !== "GET" || req.path.startsWith("/api")) { next(); return; }
    res.type("html").send(indexHtml);
  });
}

export default app;
