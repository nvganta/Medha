import { Router, type IRouter, type ErrorRequestHandler } from "express";
import { randomUUID } from "node:crypto";
import { and, desc, eq, sql } from "drizzle-orm";
import { db, booksTable, capturesTable, chaptersTable, readingSessionsTable } from "@workspace/db";
import {
  CreateCaptureBody, GetCaptureParams, GetCaptureResponse, ListCapturesResponse,
  UpdateCaptureBody, ExtractCapturePagesBody,
} from "@workspace/api-zod";
import { SessionError } from "../lib/elevenlabs";
import { editedPages, savedPages, confirmedSource } from "../lib/capture-text";
import { extractPageText, validatePagePhoto } from "../lib/extract-pages";

const router: IRouter = Router();

async function expireInterruptedWork() {
  await db.update(capturesTable).set({
    extractionStatus: "failed", processingAt: null, updatedAt: new Date(),
    error: "Page extraction was interrupted. Your saved text is safe. Reselect the photos to try again.",
  }).where(and(
    eq(capturesTable.extractionStatus, "processing"),
    sql`${capturesTable.processingAt} < now() - interval '5 minutes'`,
  ));
}

async function captureDetail(id: string) {
  const [row] = await db.select({ capture: capturesTable, book: { id: booksTable.id, title: booksTable.title, author: booksTable.author, source: booksTable.source }, readingStatus: readingSessionsTable.status })
    .from(capturesTable).innerJoin(booksTable, eq(booksTable.id, capturesTable.bookId))
    .leftJoin(readingSessionsTable, eq(readingSessionsTable.id, capturesTable.sessionId))
    .where(eq(capturesTable.id, id));
  if (!row) throw new SessionError(404, "This page draft could not be found.");
  return GetCaptureResponse.parse({ ...row.capture, bookTitle: row.book.title, readingStatus: row.readingStatus });
}

function captureId(params: unknown) {
  const parsed = GetCaptureParams.safeParse(params);
  if (!parsed.success) throw new SessionError(400, "Invalid page draft ID.");
  return parsed.data.id;
}

// Basic spending protection for this explicitly single-user, no-account app.
// No photo bytes or text are logged or retained by this limiter.
let extracting = 0;
let daily = { until: 0, calls: 0 };
const hourly = new Map<string, { until: number; calls: number }>();
function claimVisionSlot(ip: string) {
  const now = Date.now();
  if (daily.until < now) daily = { until: now + 86_400_000, calls: 0 };
  for (const [key, limit] of hourly) if (limit.until < now) hourly.delete(key);
  const limit = hourly.get(ip) ?? { until: now + 3_600_000, calls: 0 };
  if (extracting >= 2 || limit.calls >= 20 || daily.calls >= 60 || hourly.size >= 2000) {
    throw new SessionError(429, "Photo extraction is busy or has reached its usage limit. Your saved pages are safe; try again later.");
  }
  extracting++; limit.calls++; daily.calls++;
  hourly.set(ip, limit);
}

router.get("/captures", async (_req, res) => {
  await expireInterruptedWork();
  const rows = await db.select({ capture: capturesTable, bookTitle: booksTable.title, readingStatus: readingSessionsTable.status })
    .from(capturesTable).innerJoin(booksTable, eq(booksTable.id, capturesTable.bookId))
    .leftJoin(readingSessionsTable, eq(readingSessionsTable.id, capturesTable.sessionId))
    .orderBy(desc(capturesTable.updatedAt));
  res.setHeader("Cache-Control", "no-store");
  res.json(ListCapturesResponse.parse(rows.map((row) => ({ ...row.capture, bookTitle: row.bookTitle, readingStatus: row.readingStatus }))));
});

router.post("/captures", async (req, res) => {
  const input = CreateCaptureBody.safeParse(req.body);
  if (!input.success) throw new SessionError(400, "Choose your book first.");
  const [book] = await db.select({ id: booksTable.id, title: booksTable.title, author: booksTable.author, source: booksTable.source }).from(booksTable).where(eq(booksTable.id, input.data.bookId));
  if (!book || book.source !== "personal") throw new SessionError(400, "Add or choose one of your own books, not an example.");
  const id = randomUUID();
  await db.insert(capturesTable).values({ id, bookId: book.id });
  res.status(201).json(await captureDetail(id));
});

router.get("/captures/:id", async (req, res) => {
  const id = captureId(req.params);
  await expireInterruptedWork();
  res.setHeader("Cache-Control", "no-store");
  res.json(await captureDetail(id));
});

router.patch("/captures/:id", async (req, res) => {
  const id = captureId(req.params);
  const input = UpdateCaptureBody.safeParse(req.body);
  if (!input.success) throw new SessionError(400, "Check the title and page text.");
  await expireInterruptedWork();
  await db.transaction(async (tx) => {
    const [capture] = await tx.select().from(capturesTable).where(eq(capturesTable.id, id)).for("update");
    if (!capture) throw new SessionError(404, "Page draft not found.");
    if (capture.status === "confirmed") throw new SessionError(409, "These pages have already been confirmed. Start a new reading to add more.");
    if (capture.extractionStatus === "processing") throw new SessionError(409, "Wait for page extraction before editing.");
    const pages = editedPages(savedPages(capture.pages), input.data);
    await tx.update(capturesTable).set({
      title: input.data.title.trim(), pages, updatedAt: new Date(),
    }).where(eq(capturesTable.id, id));
  });
  res.json(await captureDetail(id));
});

router.post("/captures/:id/extract", async (req, res) => {
  const id = captureId(req.params);
  const input = ExtractCapturePagesBody.safeParse(req.body);
  if (!input.success) throw new SessionError(400, "Choose up to six JPEG, PNG, or WebP photos at a time.");
  const ids = input.data.photos.map((p) => p.id);
  if (new Set(ids).size !== ids.length) throw new SessionError(400, "A photo was included twice.");
  input.data.photos.forEach((p) => validatePagePhoto(p.dataUrl));
  await expireInterruptedWork();
  const before = await captureDetail(id);
  if (before.status === "confirmed") throw new SessionError(409, "Start a new reading to add more pages.");
  const photos = input.data.photos.filter((photo) => !before.pages.some((page) => page.id === photo.id));
  if (!photos.length || before.extractionStatus === "processing") { res.json(before); return; }
  const started = new Date();
  const [lease] = await db.update(capturesTable).set({
    extractionStatus: "processing", processingAt: started, error: null, updatedAt: started,
  }).where(and(
    eq(capturesTable.id, id), eq(capturesTable.status, "draft"),
    sql`${capturesTable.extractionStatus} != 'processing'`,
  )).returning();
  if (!lease) { res.json(await captureDetail(id)); return; }
  let slot = false;
  try {
    const existing = savedPages(lease.pages);
    const unseen = photos.filter((photo) => !existing.some((page) => page.id === photo.id));
    if (existing.length + unseen.length > 12) throw new SessionError(400, "Keep each reading to twelve pages or fewer.");
    if (unseen.length) {
      claimVisionSlot(req.ip ?? "single-user"); slot = true;
      const extracted = await extractPageText(unseen);
      const pages = [...existing, ...extracted];
      // Reject overly long batches without dropping any previously saved text.
      editedPages(pages, { title: lease.title, pages: pages.map(({ id: pageId, text }) => ({ id: pageId, text })) });
      await db.update(capturesTable).set({
        pages, extractionStatus: "idle", processingAt: null, error: null, updatedAt: new Date(),
      }).where(and(eq(capturesTable.id, id), eq(capturesTable.processingAt, started)));
    } else {
      await db.update(capturesTable).set({
        extractionStatus: "idle", processingAt: null, updatedAt: new Date(),
      }).where(and(eq(capturesTable.id, id), eq(capturesTable.processingAt, started)));
    }
  } catch (error) {
    req.log.warn({ captureId: id, errorType: error instanceof Error ? error.name : "unknown" }, "Page extraction failed");
    await db.update(capturesTable).set({
      extractionStatus: "failed", processingAt: null, updatedAt: new Date(),
      error: error instanceof SessionError ? error.message : "We could not read these photos. Your saved text is safe; try again with clearer photos.",
    }).where(and(eq(capturesTable.id, id), eq(capturesTable.processingAt, started)));
  } finally {
    if (slot) extracting--;
  }
  res.json(await captureDetail(id));
});

router.post("/captures/:id/confirm", async (req, res) => {
  const id = captureId(req.params);
  const input = UpdateCaptureBody.safeParse(req.body);
  if (!input.success) throw new SessionError(400, "Check the title and page text.");
  await expireInterruptedWork();
  await db.transaction(async (tx) => {
    const [capture] = await tx.select().from(capturesTable).where(eq(capturesTable.id, id)).for("update");
    if (!capture) throw new SessionError(404, "Page draft not found.");
    // Repeating a successful confirmation must never create another session.
    if (capture.sessionId) return;
    if (capture.extractionStatus === "processing") throw new SessionError(409, "Wait for your page text before confirming.");
    const pages = editedPages(savedPages(capture.pages), input.data);
    const source = confirmedSource(pages);
    await tx.select({ id: booksTable.id }).from(booksTable).where(eq(booksTable.id, capture.bookId)).for("update");
    const [last] = await tx.select({ number: chaptersTable.number }).from(chaptersTable)
      .where(eq(chaptersTable.bookId, capture.bookId)).orderBy(desc(chaptersTable.number)).limit(1);
    const number = (last?.number ?? 0) + 1;
    const title = input.data.title.trim() || `Session ${number}`;
    // Pages covered: what the reader typed, otherwise the printed numbers read from the photos.
    // A detected range far wider than the photos brought is a misread, so it is dropped.
    const seen = pages.flatMap((page) => [page.pageFrom, page.pageTo]).filter((n): n is number => typeof n === "number");
    let pageFrom = input.data.pageFrom ?? (seen.length ? Math.min(...seen) : null);
    let pageTo = input.data.pageTo ?? (seen.length ? Math.max(...seen) : null);
    if (pageFrom && !pageTo) pageTo = pageFrom + pages.length - 1;
    if (pageTo && !pageFrom) pageFrom = Math.max(1, pageTo - pages.length + 1);
    if (pageFrom && pageTo && pageTo < pageFrom) [pageFrom, pageTo] = [pageTo, pageFrom];
    const typed = input.data.pageFrom != null || input.data.pageTo != null;
    if (!typed && pageFrom && pageTo && pageTo - pageFrom + 1 > pages.length * 2 + 2) { pageFrom = null; pageTo = null; }
    const [chapter] = await tx.insert(chaptersTable).values({
      bookId: capture.bookId, number, title, text: source, wordCount: source.split(/\s+/).length,
    }).returning();
    const now = new Date();
    const [session] = await tx.insert(readingSessionsTable).values({
      bookId: capture.bookId, chapterId: chapter!.id, startedAt: now,
      status: "prepared", source: "pages", captureId: id, durationSeconds: 0,
      pageFrom, pageTo, pageCount: pages.length,
    }).returning();
    await tx.update(capturesTable).set({
      pages, title, status: "confirmed", sessionId: session!.id, updatedAt: now,
      error: null, extractionStatus: "idle",
    }).where(eq(capturesTable.id, id));
  });
  res.json(await captureDetail(id));
});

const onError: ErrorRequestHandler = (error, req, res, _next) => {
  req.log.warn({ errorType: error instanceof Error ? error.name : "unknown" }, "Page capture request failed");
  res.status(error instanceof SessionError ? error.status : 500).json({
    error: error instanceof SessionError ? error.message : "The page draft could not be saved. Please retry.",
  });
};
router.use(onError);
export default router;
