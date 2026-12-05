import { Router, type IRouter, type ErrorRequestHandler } from "express";
import { and, eq, isNull, lt, or, sql } from "drizzle-orm";
import { db, readingSessionsTable, chaptersTable } from "@workspace/db";
import { PreparePrimerParams, BeginUploadedReadingParams, NarratePrimerParams, GetSessionResponse } from "@workspace/api-zod";
import { loadReadingSession, sessionDetail } from "../lib/reading-session";
import { generateReadingPrimer } from "../lib/reading-primer";
import { narrateSavedPrimer } from "../lib/primer-narration";
import { SessionError } from "../lib/elevenlabs";

const router: IRouter = Router();
let generating = 0;
let daily = { until: 0, calls: 0 };

// What this reader already read and understood in this book, so new context continues from it.
async function earlierSessions(bookId: number, beforeId: number) {
  const rows = await db.select({
    id: readingSessionsTable.id, analysis: readingSessionsTable.analysis,
    pageFrom: readingSessionsTable.pageFrom, pageTo: readingSessionsTable.pageTo, text: chaptersTable.text,
  }).from(readingSessionsTable).innerJoin(chaptersTable, eq(chaptersTable.id, readingSessionsTable.chapterId))
    .where(and(eq(readingSessionsTable.bookId, bookId), lt(readingSessionsTable.id, beforeId), eq(readingSessionsTable.status, "read")))
    .orderBy(readingSessionsTable.id);
  if (!rows.length) return null;
  const sessions = rows.flatMap((row, i) => {
    const analysis = GetSessionResponse.shape.analysis.safeParse(row.analysis).data;
    if (!analysis) return [];
    return [{
      session: i + 1, pages: row.pageFrom && row.pageTo ? `${row.pageFrom}-${row.pageTo}` : null,
      their_takeaway: analysis.takeaway, what_stuck: analysis.concepts_locked_in.map((c) => c.name),
      did_not_get: analysis.concepts_missed,
    }];
  }).slice(-6);
  return { sessions, whereTheyStopped: rows.at(-1)!.text.slice(-1500) };
}

router.post("/sessions/:id/primer", async (req, res): Promise<void> => {
  const params = PreparePrimerParams.safeParse(req.params);
  if (!params.success) throw new SessionError(400, "Invalid session ID.");
  const id = params.data.id;
  let row = await loadReadingSession(id);
  if (!row) throw new SessionError(404, "Reading session not found.");
  if (row.session.primer) { res.json(sessionDetail(row)); return; }
  if (row.session.primerStatus === "processing") { res.json(sessionDetail(row)); return; }
  if (generating >= 2) throw new SessionError(429, "Medha is preparing other context. Please retry shortly.");
  if (daily.until < Date.now()) daily = { until: Date.now() + 86_400_000, calls: 0 };
  if (daily.calls >= 60) throw new SessionError(429, "Today's context limit has been reached. Your pages are saved.");
  const lease = new Date();
  const [claimed] = await db.update(readingSessionsTable).set({
    primerStatus: "processing", primerProcessingAt: lease, primerError: null,
  }).where(and(
    eq(readingSessionsTable.id, id), isNull(readingSessionsTable.primer),
    or(sql`${readingSessionsTable.primerStatus} <> 'processing'`,
      isNull(readingSessionsTable.primerProcessingAt),
      lt(readingSessionsTable.primerProcessingAt, new Date(Date.now() - 120_000))),
  )).returning();
  if (!claimed) {
    row = await loadReadingSession(id);
    res.json(sessionDetail(row!)); return;
  }
  generating++; daily.calls++;
  try {
    const primer = await generateReadingPrimer(row.book.title, row.chapter.text, row.book.author, row.chapter.title, await earlierSessions(row.session.bookId, row.session.id));
    await db.update(readingSessionsTable).set({
      primer, primerStatus: "complete", primerError: null, primerProcessingAt: null,
    }).where(and(eq(readingSessionsTable.id, id), eq(readingSessionsTable.primerProcessingAt, lease)));
  } catch (error) {
    await db.update(readingSessionsTable).set({
      primerStatus: "failed", primerProcessingAt: null,
      primerError: "The context could not be prepared. Your pages are safe; try again.",
    }).where(and(eq(readingSessionsTable.id, id), eq(readingSessionsTable.primerProcessingAt, lease)));
    req.log.warn({ errorType: error instanceof Error ? error.name : "unknown" }, "Pre-reading context failed");
  } finally { generating--; }
  res.json(sessionDetail((await loadReadingSession(id))!));
});

router.post("/sessions/:id/begin", async (req, res): Promise<void> => {
  const params = BeginUploadedReadingParams.safeParse(req.params);
  if (!params.success) throw new SessionError(400, "Invalid session ID.");
  const id = params.data.id;
  await db.transaction(async (tx) => {
    const [session] = await tx.select().from(readingSessionsTable).where(eq(readingSessionsTable.id, id)).for("update");
    if (!session) throw new SessionError(404, "Reading session not found.");
    if (session.source !== "pages") throw new SessionError(409, "Use the chapter reader for this session.");
    if (session.status !== "prepared") return; // Safe to repeat; never reset a finished reading.
    if (!session.primer) throw new SessionError(409, "Prepare your reading context first.");
    await tx.update(readingSessionsTable).set({ status: "reading", startedAt: new Date(), endedAt: null })
      .where(eq(readingSessionsTable.id, id));
  });
  res.json(sessionDetail((await loadReadingSession(id))!));
});

router.post("/sessions/:id/primer/audio", async (req, res): Promise<void> => {
  const params = NarratePrimerParams.safeParse(req.params);
  if (!params.success) throw new SessionError(400, "Invalid session ID.");
  const row = await loadReadingSession(params.data.id);
  if (!row) throw new SessionError(404, "Reading session not found.");
  const primer = sessionDetail(row).primer;
  if (!primer) throw new SessionError(409, "Prepare your written context before listening.");
  const audio = await narrateSavedPrimer(row.session.id, primer.spoken_script);
  res.set({ "Content-Type": "audio/mpeg", "Cache-Control": "private, no-store" }).send(audio);
});

const onError: ErrorRequestHandler = (error, req, res, _next) => {
  req.log.warn({ errorType: error instanceof Error ? error.name : "unknown" }, "Reading preparation request failed");
  res.status(error instanceof SessionError ? error.status : 500).json({
    error: error instanceof SessionError ? error.message : "This reading could not be prepared. Your pages are safe; please retry.",
  });
};
router.use(onError);
export default router;
