import { randomUUID } from "node:crypto";
import { Router, type IRouter, type ErrorRequestHandler } from "express";
import { and, desc, eq, isNotNull, lt, ne, sql } from "drizzle-orm";
import { z } from "zod/v4";
import { db, readingSessionsTable } from "@workspace/db";
import {
  GetSessionParams, PrepareExplanationParams, PrepareExplanationResponse,
  AttachConversationParams, AttachConversationBody, AnalyzeSessionParams,
  GetSessionResponse,
} from "@workspace/api-zod";
import { loadReadingSession, sessionDetail } from "../lib/reading-session";
import { elevenlabsRequest, fetchConversation, verifyConversation, transcriptTurns, SessionError } from "../lib/elevenlabs";
import { analyzeReading } from "../lib/analyze-reading";

const router: IRouter = Router();
const signRequests = new Map<number, number>();

router.get("/sessions/:id", async (req, res): Promise<void> => {
  const params = GetSessionParams.safeParse(req.params);
  if (!params.success) throw new SessionError(400, "Invalid session ID.");
  const row = await loadReadingSession(params.data.id);
  if (!row) throw new SessionError(404, "Reading session not found.");
  res.json(sessionDetail(row));
});

router.post("/sessions/:id/explanation", async (req, res): Promise<void> => {
  const params = PrepareExplanationParams.safeParse(req.params);
  if (!params.success) throw new SessionError(400, "Invalid session ID.");
  const row = await loadReadingSession(params.data.id);
  if (!row) throw new SessionError(404, "Reading session not found.");
  if (row.session.status !== "read") throw new SessionError(409, "Finish reading this chapter before explaining it.");
  if (row.session.conversationId || row.session.analysis) throw new SessionError(409, "This session already has a conversation. Recover it instead.");
  if (Date.now() - (signRequests.get(row.session.id) ?? 0) < 2000) {
    throw new SessionError(429, "Please wait a moment before reconnecting.");
  }
  if (signRequests.size > 2000) signRequests.clear();
  signRequests.set(row.session.id, Date.now());
  const configuredAgent = process.env.ELEVENLABS_AGENT_ID;
  if (!configuredAgent) throw new SessionError(503, "The Medha voice agent has not been configured.");
  const active = await db.transaction(async (tx) => {
    const [locked] = await tx.select().from(readingSessionsTable)
      .where(eq(readingSessionsTable.id, row.session.id)).for("update");
    if (locked!.conversationId || locked!.analysis) throw new SessionError(409, "This session already has a conversation.");
    const [updated] = await tx.update(readingSessionsTable).set({
      attemptId: locked!.attemptId ?? randomUUID(), agentId: locked!.agentId ?? configuredAgent,
      explanationStatus: "in_progress", explanationError: null,
    }).where(eq(readingSessionsTable.id, row.session.id)).returning();
    return updated!;
  });
  const [previous] = await db.select({ analysis: readingSessionsTable.analysis }).from(readingSessionsTable)
    .where(and(
      eq(readingSessionsTable.bookId, active.bookId),
      ne(readingSessionsTable.id, active.id),
      lt(readingSessionsTable.startedAt, active.startedAt),
      isNotNull(readingSessionsTable.analysis),
    )).orderBy(desc(readingSessionsTable.startedAt)).limit(1);
  const previousAnalysis = previous ? GetSessionResponse.shape.analysis.parse(previous.analysis) : null;
  const signed = z.object({ signed_url: z.string().url() }).parse(
    await elevenlabsRequest(`/v1/convai/conversation/get_signed_url?agent_id=${encodeURIComponent(active.agentId!)}`),
  );
  res.setHeader("Cache-Control", "no-store");
  res.json(PrepareExplanationResponse.parse({
    signedUrl: signed.signed_url,
    attemptId: active.attemptId,
    userId: `medha:${active.id}:${active.attemptId}`,
    dynamicVariables: {
      opening_line: "Tell me what you just read.", mode: "explain",
      book_title: row.book.title, chapter_title: row.chapter.title, chapter_text: row.chapter.text,
      missed_concepts: previousAnalysis?.concepts_missed.length ? previousAnalysis.concepts_missed.join("; ") : "none",
    },
  }));
});

router.post("/sessions/:id/conversation", async (req, res): Promise<void> => {
  const params = AttachConversationParams.safeParse(req.params);
  const body = AttachConversationBody.safeParse(req.body);
  if (!params.success || !body.success) throw new SessionError(400, "Invalid conversation details.");
  const row = await loadReadingSession(params.data.id);
  if (!row) throw new SessionError(404, "Reading session not found.");
  if (row.session.status !== "read" || !row.session.attemptId || row.session.attemptId !== body.data.attemptId) {
    throw new SessionError(409, "This conversation attempt is no longer current.");
  }
  if (row.session.conversationId && row.session.conversationId !== body.data.conversationId) {
    throw new SessionError(409, "Another conversation is already saved for this session.");
  }
  if (!row.session.conversationId) {
    const conversation = await fetchConversation(body.data.conversationId);
    verifyConversation(conversation, row.session);
    if (conversation.conversation_id !== body.data.conversationId) throw new SessionError(409, "The conversation ID does not match.");
    await db.update(readingSessionsTable).set({
      conversationId: body.data.conversationId, explanationStatus: "in_progress", explanationError: null,
    }).where(and(
      eq(readingSessionsTable.id, row.session.id),
      eq(readingSessionsTable.attemptId, body.data.attemptId),
      sql`${readingSessionsTable.conversationId} IS NULL`,
    ));
  }
  const saved = (await loadReadingSession(row.session.id))!;
  if (saved.session.conversationId !== body.data.conversationId) {
    throw new SessionError(409, "Another conversation was saved at the same time. Reopen the session to recover it.");
  }
  res.json(sessionDetail(saved));
});

router.post("/sessions/:id/analysis", async (req, res): Promise<void> => {
  const params = AnalyzeSessionParams.safeParse(req.params);
  if (!params.success) throw new SessionError(400, "Invalid session ID.");
  const row = await loadReadingSession(params.data.id);
  if (!row) throw new SessionError(404, "Reading session not found.");
  if (row.session.analysis) { res.json(sessionDetail(row)); return; }
  if (!row.session.conversationId) throw new SessionError(409, "Start and save a voice conversation first.");
  // A durable lease prevents double billing from repeated clicks or concurrent tabs.
  // An expired lease can be reclaimed after a server restart.
  const [lease] = await db.update(readingSessionsTable).set({
    explanationStatus: "processing", processingAt: new Date(), explanationError: null,
  }).where(and(
    eq(readingSessionsTable.id, row.session.id),
    sql`${readingSessionsTable.analysis} IS NULL`,
    sql`(${readingSessionsTable.processingAt} IS NULL OR ${readingSessionsTable.processingAt} < now() - interval '5 minutes')`,
  )).returning();
  if (!lease) { res.json(sessionDetail((await loadReadingSession(row.session.id))!)); return; }
  try {
    const conversation = await fetchConversation(row.session.conversationId);
    verifyConversation(conversation, row.session);
    const transcript = transcriptTurns(conversation);
    await db.update(readingSessionsTable).set({ transcript }).where(eq(readingSessionsTable.id, row.session.id));
    if (!["done", "failed"].includes(conversation.status)) {
      await db.update(readingSessionsTable).set({ processingAt: null }).where(eq(readingSessionsTable.id, row.session.id));
      res.json(sessionDetail((await loadReadingSession(row.session.id))!));
      return;
    }
    if (!transcript.some((turn) => turn.role === "user")) {
      throw new SessionError(422, "No spoken explanation was captured. Your reading is saved. Open the chapter again to try a new session.");
    }
    // The transcript is persisted before any LLM request; a failure can be retried.
    const analysis = await analyzeReading(row.chapter.text, transcript);
    await db.update(readingSessionsTable).set({
      analysis, explanationStatus: "complete", explanationError: null, processingAt: null,
    }).where(eq(readingSessionsTable.id, row.session.id));
  } catch (error) {
    req.log.warn({ sessionId: row.session.id, errorType: error instanceof Error ? error.name : "unknown" }, "Session analysis did not complete");
    await db.update(readingSessionsTable).set({
      explanationStatus: "failed", processingAt: null,
      explanationError: error instanceof SessionError ? error.message :
        "Your conversation is saved, but the analysis could not finish. Please retry.",
    }).where(eq(readingSessionsTable.id, row.session.id));
  }
  res.json(sessionDetail((await loadReadingSession(row.session.id))!));
});

const handleError: ErrorRequestHandler = (error, req, res, _next) => {
  const status = error instanceof SessionError ? error.status : 500;
  req.log.warn({ status, errorType: error instanceof Error ? error.name : "unknown" }, "Explanation request failed");
  res.status(status).json({ error: error instanceof SessionError ? error.message : "The request could not finish. Your reading is saved; please retry." });
};
router.use(handleError);
export default router;
