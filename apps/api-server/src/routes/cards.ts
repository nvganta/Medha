import { Router, type IRouter, type ErrorRequestHandler } from "express";
import { and, eq, isNull, lt, or, sql } from "drizzle-orm";
import { db, readingSessionsTable, sessionCardsTable, booksTable } from "@workspace/db";
import { generateImage } from "@workspace/ai";
import { GenerateCardParams, GetCardParams, GetCardResponse, GetSessionResponse } from "@workspace/api-zod";
import { loadReadingSession, sessionDetail } from "../lib/reading-session";
import { SessionError } from "../lib/elevenlabs";
import { bookProgress } from "./books";
import { computeActivity } from "../lib/activity";

const router: IRouter = Router();
let generating = 0;
let daily = { until: 0, calls: 0 };

// One house style keeps every sketch recognisably Medha: a whiteboard-explainer drawing,
// the kind a teacher makes while talking. What it shows is what the pages covered.
export function sketchImagePrompt(sketchPrompt: string) {
  return `${sketchPrompt.trim()}

Style: a quick, loose hand-drawn explainer sketch, like a whiteboard-animation frame or a sketchnote drawn live
while someone talks. Bold black brush-pen outlines with varied line weight, flat soft grey marker wash for shadow,
lots of clean white paper showing. Simple cartoon figures with clear, expressive faces and gestures; few details,
no cross-hatching, no engraving texture, no realism. One warm spot colour (a rose-magenta) used sparingly to pull the
eye to the single most important thing in each scene. Three scenes side by side on one wide sheet, separated by
white space, not boxed panels. Hand-lettered labels in neat capital letters, spelled exactly as given
in the double quotes and nowhere else. No other text, no speech bubbles, no captions, no signature, no logo, no frame.`;
}

router.post("/sessions/:id/card", async (req, res): Promise<void> => {
  const params = GenerateCardParams.safeParse(req.params);
  if (!params.success) throw new SessionError(400, "Invalid session ID.");
  const id = params.data.id;
  const row = await loadReadingSession(id);
  if (!row) throw new SessionError(404, "Reading session not found.");
  const analysis = GetSessionResponse.shape.analysis.parse(row.session.analysis);
  if (!analysis) throw new SessionError(409, "Explain what you read first. The sketch is drawn once your reflection is ready.");
  if (row.session.cardStatus === "complete") { res.json(sessionDetail(row)); return; }
  if (generating >= 2) throw new SessionError(429, "Medha is drawing other sketches. Please retry shortly.");
  if (daily.until < Date.now()) daily = { until: Date.now() + 86_400_000, calls: 0 };
  if (daily.calls >= 40) throw new SessionError(429, "Today's sketch limit has been reached. Your reflection is saved.");
  // A durable lease prevents paying for the same drawing twice.
  const lease = new Date();
  const [claimed] = await db.update(readingSessionsTable).set({
    cardStatus: "processing", cardProcessingAt: lease, cardError: null,
  }).where(and(
    eq(readingSessionsTable.id, id),
    sql`${readingSessionsTable.cardStatus} <> 'complete'`,
    or(sql`${readingSessionsTable.cardStatus} <> 'processing'`,
      isNull(readingSessionsTable.cardProcessingAt),
      lt(readingSessionsTable.cardProcessingAt, new Date(Date.now() - 180_000))),
  )).returning();
  if (!claimed) { res.json(sessionDetail((await loadReadingSession(id))!)); return; }
  generating++; daily.calls++;
  try {
    const image = await generateImage(sketchImagePrompt(analysis.illustration_prompt), "1536x1024");
    if (image.bytes.length < 1000 || image.bytes.length > 8_000_000) throw new Error("Unusable image");
    await db.transaction(async (tx) => {
      const value = { image: image.bytes.toString("base64"), mime: image.mime };
      await tx.insert(sessionCardsTable).values({ sessionId: id, ...value })
        .onConflictDoUpdate({ target: sessionCardsTable.sessionId, set: value });
      await tx.update(readingSessionsTable).set({ cardStatus: "complete", cardError: null, cardProcessingAt: null })
        .where(eq(readingSessionsTable.id, id));
    });
  } catch (error) {
    req.log.warn({
      sessionId: id, errorType: error instanceof Error ? error.name : "unknown",
      status: (error as { status?: number }).status, code: (error as { code?: string }).code,
    }, "Context sketch failed");
    await db.update(readingSessionsTable).set({
      cardStatus: "failed", cardProcessingAt: null,
      cardError: "The sketch could not be drawn. Your reflection is saved; try the sketch again.",
    }).where(and(eq(readingSessionsTable.id, id), eq(readingSessionsTable.cardProcessingAt, lease)));
  } finally { generating--; }
  res.json(sessionDetail((await loadReadingSession(id))!));
});

router.get("/sessions/:id/card/image", async (req, res): Promise<void> => {
  const params = GenerateCardParams.safeParse(req.params);
  if (!params.success) throw new SessionError(400, "Invalid session ID.");
  const [card] = await db.select().from(sessionCardsTable).where(eq(sessionCardsTable.sessionId, params.data.id));
  if (!card) throw new SessionError(404, "This reading has no sketch yet.");
  res.set({ "Content-Type": card.mime, "Cache-Control": "public, max-age=3600" })
    .send(Buffer.from(card.image, "base64"));
});

export async function loadShareCard(id: number, known?: Awaited<ReturnType<typeof computeActivity>>) {
  const row = await loadReadingSession(id);
  if (!row) return null;
  const analysis = GetSessionResponse.shape.analysis.parse(row.session.analysis);
  if (!analysis) return null;
  const [book] = await db.select({ author: booksTable.author, hasCover: sql<boolean>`${booksTable.cover} is not null` })
    .from(booksTable).where(eq(booksTable.id, row.session.bookId));
  const progress = await bookProgress(row.session.bookId);
  const at = progress.steps.findIndex((step) => step.id === row.session.id);
  // Deliberately excludes the transcript and missed concepts: a card shows what was understood.
  return GetCardResponse.parse({
    sessionId: row.session.id, bookId: row.session.bookId, bookTitle: row.book.title, author: book?.author ?? "",
    chapterTitle: row.chapter.title, date: (row.session.endedAt ?? row.session.startedAt).toISOString(),
    takeaway: analysis.takeaway, challengeQuestion: analysis.challenge_question,
    lockedIn: analysis.concepts_locked_in.map((concept) => concept.name),
    hasImage: row.session.cardStatus === "complete",
    missedCount: analysis.concepts_missed.length, wordCount: row.chapter.wordCount,
    durationSeconds: row.session.durationSeconds, hasCover: book?.hasCover ?? false,
    earned: (known ?? await computeActivity()).earnedBySession.get(row.session.id) ?? [],
    visualTitle: analysis.visual_title || null, hasSketch: row.session.cardStatus === "complete",
    sessionNumber: row.number, pageFrom: row.session.pageFrom, pageTo: row.session.pageTo,
    sessionCount: progress.steps.length, daysReading: progress.days,
    progress: {
      unit: progress.unit, total: progress.total,
      before: at > 0 ? progress.steps[at - 1]!.reach : 0,
      after: at >= 0 ? progress.steps[at]!.reach : (progress.steps.at(-1)?.reach ?? 0),
      marks: progress.steps.slice(0, Math.max(0, at)).map((step) => step.reach),
    },
  });
}

router.get("/cards/:id", async (req, res): Promise<void> => {
  const params = GetCardParams.safeParse(req.params);
  if (!params.success) throw new SessionError(400, "Invalid card.");
  const card = await loadShareCard(params.data.id);
  if (!card) throw new SessionError(404, "This card does not exist yet.");
  res.json(card);
});

const onError: ErrorRequestHandler = (error, req, res, _next) => {
  req.log.warn({ errorType: error instanceof Error ? error.name : "unknown" }, "Card request failed");
  res.status(error instanceof SessionError ? error.status : 500).json({
    error: error instanceof SessionError ? error.message : "The card could not be prepared. Your reflection is saved.",
  });
};
router.use(onError);
export default router;
