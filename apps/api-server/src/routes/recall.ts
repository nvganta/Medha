import { randomUUID } from "node:crypto";
import { Router, type IRouter, type ErrorRequestHandler } from "express";
import { and, desc, eq, isNotNull } from "drizzle-orm";
import { z } from "zod/v4";
import { db, readingSessionsTable } from "@workspace/db";
import {
  GetBookRecallParams, GetBookRecallResponse, StartRecallParams, StartRecallResponse, StartContextTalkParams, StartContextTalkResponse,
  FinishRecallParams, GetSessionResponse,
} from "@workspace/api-zod";
import { loadReadingSession } from "../lib/reading-session";
import { elevenlabsRequest, SessionError } from "../lib/elevenlabs";
import { loadShareCard } from "./cards";

const router: IRouter = Router();
const signRequests = new Map<number, number>();

// Recall is owed for the most recent understood reading of a book, once.
async function recallStatus(bookId: number) {
  const [latest] = await db.select({ id: readingSessionsTable.id, recalledAt: readingSessionsTable.recalledAt })
    .from(readingSessionsTable)
    .where(and(eq(readingSessionsTable.bookId, bookId), isNotNull(readingSessionsTable.analysis)))
    .orderBy(desc(readingSessionsTable.startedAt)).limit(1);
  if (!latest || latest.recalledAt) return GetBookRecallResponse.parse({ due: false, card: null });
  const card = await loadShareCard(latest.id);
  return GetBookRecallResponse.parse({ due: !!card, card });
}

router.get("/books/:id/recall", async (req, res): Promise<void> => {
  const params = GetBookRecallParams.safeParse(req.params);
  if (!params.success) throw new SessionError(400, "Invalid book.");
  res.json(await recallStatus(params.data.id));
});

router.post("/sessions/:id/recall", async (req, res): Promise<void> => {
  const params = StartRecallParams.safeParse(req.params);
  if (!params.success) throw new SessionError(400, "Invalid session ID.");
  const row = await loadReadingSession(params.data.id);
  if (!row) throw new SessionError(404, "Reading session not found.");
  const analysis = GetSessionResponse.shape.analysis.parse(row.session.analysis);
  if (!analysis) throw new SessionError(409, "There is nothing to recall from this reading yet.");
  if (Date.now() - (signRequests.get(row.session.id) ?? 0) < 2000) {
    throw new SessionError(429, "Please wait a moment before reconnecting.");
  }
  if (signRequests.size > 2000) signRequests.clear();
  signRequests.set(row.session.id, Date.now());
  const agentId = process.env.ELEVENLABS_AGENT_ID;
  if (!agentId) throw new SessionError(503, "The Medha voice agent has not been configured.");
  const signed = z.object({ signed_url: z.string().url() }).parse(
    await elevenlabsRequest(`/v1/convai/conversation/get_signed_url?agent_id=${encodeURIComponent(agentId)}`),
  );
  const attemptId = randomUUID();
  res.setHeader("Cache-Control", "no-store");
  res.json(StartRecallResponse.parse({
    signedUrl: signed.signed_url, attemptId,
    userId: `medha:recall:${row.session.id}:${attemptId}`,
    dynamicVariables: {
      opening_line: `Before you go on: last time you read ${row.chapter.title}. What do you remember from it?`,
      mode: "recall",
      book_title: row.book.title, chapter_title: row.chapter.title, chapter_text: row.chapter.text,
      missed_concepts: analysis.concepts_missed.length ? analysis.concepts_missed.join("; ") : "none",
    },
  }));
});

// A spoken back-and-forth about the background, before the reader has read anything.
router.post("/sessions/:id/context-talk", async (req, res): Promise<void> => {
  const params = StartContextTalkParams.safeParse(req.params);
  if (!params.success) throw new SessionError(400, "Invalid session ID.");
  const row = await loadReadingSession(params.data.id);
  if (!row) throw new SessionError(404, "Reading session not found.");
  if (row.session.status === "read") throw new SessionError(409, "You have already read this. Explain it back instead.");
  if (Date.now() - (signRequests.get(-row.session.id) ?? 0) < 2000) {
    throw new SessionError(429, "Please wait a moment before reconnecting.");
  }
  if (signRequests.size > 2000) signRequests.clear();
  signRequests.set(-row.session.id, Date.now());
  const agentId = process.env.ELEVENLABS_AGENT_ID;
  if (!agentId) throw new SessionError(503, "The Medha voice agent has not been configured.");
  const signed = z.object({ signed_url: z.string().url() }).parse(
    await elevenlabsRequest(`/v1/convai/conversation/get_signed_url?agent_id=${encodeURIComponent(agentId)}`),
  );
  const attemptId = randomUUID();
  res.setHeader("Cache-Control", "no-store");
  res.json(StartContextTalkResponse.parse({
    signedUrl: signed.signed_url, attemptId,
    userId: `medha:context:${row.session.id}:${attemptId}`,
    dynamicVariables: {
      opening_line: `You're about to read ${/^Reading \d+$/.test(row.chapter.title) ? "your pages" : row.chapter.title} from ${row.book.title}. Want me to set the scene, or is there something you're wondering about first?`,
      mode: "context",
      book_title: row.book.title, chapter_title: row.chapter.title, chapter_text: row.chapter.text,
      missed_concepts: "none",
    },
  }));
});

router.post("/sessions/:id/recall/done", async (req, res): Promise<void> => {
  const params = FinishRecallParams.safeParse(req.params);
  if (!params.success) throw new SessionError(400, "Invalid session ID.");
  const [session] = await db.update(readingSessionsTable).set({ recalledAt: new Date() })
    .where(eq(readingSessionsTable.id, params.data.id)).returning({ bookId: readingSessionsTable.bookId });
  if (!session) throw new SessionError(404, "Reading session not found.");
  res.json(await recallStatus(session.bookId));
});

const onError: ErrorRequestHandler = (error, req, res, _next) => {
  req.log.warn({ errorType: error instanceof Error ? error.name : "unknown" }, "Recall request failed");
  res.status(error instanceof SessionError ? error.status : 500).json({
    error: error instanceof SessionError ? error.message : "Recall could not be opened. You can skip it and keep reading.",
  });
};
router.use(onError);
export default router;
