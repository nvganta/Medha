import { Router, type IRouter } from "express";
import { and, desc, eq, sql } from "drizzle-orm";
import { db, booksTable, chaptersTable, readingSessionsTable } from "@workspace/db";
import {
  ListBooksResponse, GetBookParams, GetBookResponse,
  GetChapterParams, GetChapterResponse, StartReadingBody,
  StartReadingResponse, FinishReadingParams, FinishReadingResponse,
  CreatePersonalBookBody, CreatePersonalBookResponse,
} from "@workspace/api-zod";

const router: IRouter = Router();

async function bookshelf() {
  const [books, chapters, sessions] = await Promise.all([
    db.select().from(booksTable).orderBy(booksTable.id),
    db.select({ id: chaptersTable.id, bookId: chaptersTable.bookId }).from(chaptersTable),
    db.select().from(readingSessionsTable).where(eq(readingSessionsTable.status, "read")),
  ]);
  return books.map((book) => ({
    ...book,
    chapterCount: chapters.filter((c) => c.bookId === book.id).length,
    completedChapters: new Set(sessions.filter((s) => s.bookId === book.id).map((s) => s.chapterId)).size,
    totalSeconds: sessions.filter((s) => s.bookId === book.id).reduce((total, s) => total + s.durationSeconds, 0),
  }));
}

async function sessionResult(id: number) {
  const [session] = await db.select({
    id: readingSessionsTable.id, bookId: readingSessionsTable.bookId,
    chapterId: readingSessionsTable.chapterId, chapterTitle: chaptersTable.title,
    startedAt: readingSessionsTable.startedAt, endedAt: readingSessionsTable.endedAt,
    durationSeconds: readingSessionsTable.durationSeconds, status: readingSessionsTable.status,
    explanationStatus: readingSessionsTable.explanationStatus,
    source: readingSessionsTable.source, captureId: readingSessionsTable.captureId,
  }).from(readingSessionsTable).innerJoin(chaptersTable, eq(chaptersTable.id, readingSessionsTable.chapterId))
    .where(eq(readingSessionsTable.id, id));
  return session ? { ...session, startedAt: session.startedAt.toISOString(), endedAt: session.endedAt?.toISOString() ?? null } : null;
}

router.get("/books", async (_req, res): Promise<void> => {
  res.json(ListBooksResponse.parse(await bookshelf()));
});

router.post("/books", async (req, res): Promise<void> => {
  const parsed = CreatePersonalBookBody.safeParse(req.body);
  if (!parsed.success || !parsed.data.title.trim()) {
    res.status(400).json({ error: "Enter the title of your book." }); return;
  }
  const [book] = await db.insert(booksTable).values({
    title: parsed.data.title.trim(), author: parsed.data.author.trim(),
    description: "Your pages and the ideas you take from them.",
    category: "Your book", source: "personal", gutenbergId: null,
  }).returning();
  res.status(201).json(CreatePersonalBookResponse.parse({
    ...book, chapterCount: 0, completedChapters: 0, totalSeconds: 0,
  }));
});

router.get("/books/:id", async (req, res): Promise<void> => {
  const parsed = GetBookParams.safeParse(req.params);
  if (!parsed.success) { res.status(400).json({ error: "Invalid book ID" }); return; }
  const book = (await bookshelf()).find((b) => b.id === parsed.data.id);
  if (!book) { res.status(404).json({ error: "Book not found" }); return; }
  const [chapters, sessions] = await Promise.all([
    db.select({ id: chaptersTable.id, bookId: chaptersTable.bookId, number: chaptersTable.number,
      title: chaptersTable.title, wordCount: chaptersTable.wordCount })
      .from(chaptersTable).where(eq(chaptersTable.bookId, book.id)).orderBy(chaptersTable.number),
    db.select().from(readingSessionsTable).where(eq(readingSessionsTable.bookId, book.id))
      .orderBy(desc(readingSessionsTable.startedAt)),
  ]);
  const completed = new Set(sessions.filter((s) => s.status === "read").map((s) => s.chapterId));
  res.json(GetBookResponse.parse({
    book, chapters: chapters.map((c) => ({ ...c, completed: completed.has(c.id) })),
    sessions: sessions.map((s) => ({ ...s,
      chapterTitle: chapters.find((c) => c.id === s.chapterId)!.title,
      startedAt: s.startedAt.toISOString(), endedAt: s.endedAt?.toISOString() ?? null,
    })),
  }));
});

router.get("/chapters/:id", async (req, res): Promise<void> => {
  const parsed = GetChapterParams.safeParse(req.params);
  if (!parsed.success) { res.status(400).json({ error: "Invalid chapter ID" }); return; }
  const [row] = await db.select({ chapter: chaptersTable, book: booksTable })
    .from(chaptersTable).innerJoin(booksTable, eq(booksTable.id, chaptersTable.bookId))
    .where(eq(chaptersTable.id, parsed.data.id));
  if (!row) { res.status(404).json({ error: "Chapter not found" }); return; }
  const [completed] = await db.select({ id: readingSessionsTable.id }).from(readingSessionsTable)
    .where(and(eq(readingSessionsTable.chapterId, row.chapter.id), eq(readingSessionsTable.status, "read"))).limit(1);
  res.json(GetChapterResponse.parse({ ...row.chapter, bookTitle: row.book.title, author: row.book.author, completed: !!completed }));
});

router.post("/sessions", async (req, res): Promise<void> => {
  const parsed = StartReadingBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "Invalid chapter" }); return; }
  const [chapter] = await db.select().from(chaptersTable).where(eq(chaptersTable.id, parsed.data.chapterId));
  if (!chapter) { res.status(404).json({ error: "Chapter not found" }); return; }
  const [created] = await db.insert(readingSessionsTable).values({
    bookId: chapter.bookId, chapterId: chapter.id, activeChapterId: chapter.id,
  }).onConflictDoNothing().returning();
  const active = created ?? (await db.select().from(readingSessionsTable)
    .where(eq(readingSessionsTable.activeChapterId, chapter.id)))[0];
  if (!active) throw new Error("Unable to start reading session");
  res.status(201).json(StartReadingResponse.parse(await sessionResult(active.id)));
});

router.post("/sessions/:id/finish", async (req, res): Promise<void> => {
  const parsed = FinishReadingParams.safeParse(req.params);
  if (!parsed.success) { res.status(400).json({ error: "Invalid session ID" }); return; }
  const existing = await sessionResult(parsed.data.id);
  if (!existing) { res.status(404).json({ error: "Session not found" }); return; }
  if (existing.status === "prepared") { res.status(409).json({ error: "Start reading after reviewing your context, then return here when finished." }); return; }
  await db.update(readingSessionsTable).set({
    endedAt: sql`now()`, status: "read", activeChapterId: null,
    durationSeconds: sql`CASE WHEN ${readingSessionsTable.source} = 'pages' THEN 0 ELSE GREATEST(0, FLOOR(EXTRACT(EPOCH FROM (now() - ${readingSessionsTable.startedAt}))))::integer END`,
  }).where(and(eq(readingSessionsTable.id, parsed.data.id), eq(readingSessionsTable.status, "reading")));
  const session = await sessionResult(parsed.data.id);
  if (!session) { res.status(404).json({ error: "Session not found" }); return; }
  res.json(FinishReadingResponse.parse(session));
});

export default router;
