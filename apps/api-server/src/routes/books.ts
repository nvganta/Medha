import { Router, type IRouter } from "express";
import { and, desc, eq, sql, getTableColumns } from "drizzle-orm";
import { db, booksTable, chaptersTable, readingSessionsTable } from "@workspace/db";
import {
  ListBooksResponse, GetBookParams, GetBookResponse,
  GetChapterParams, GetChapterResponse, StartReadingBody,
  StartReadingResponse, FinishReadingParams, FinishReadingResponse,
  CreatePersonalBookBody, CreatePersonalBookResponse, SetBookCoverParams, SetBookCoverBody, RateBookParams, RateBookBody, SetBookPagesBody,
} from "@workspace/api-zod";
import { validatePagePhoto } from "../lib/extract-pages";
import { sessionNumber } from "../lib/reading-session";
import { SessionError } from "../lib/elevenlabs";
import { progressSteps, daysReading, type ReadRow } from "../lib/progress";

const router: IRouter = Router();

// The cover photo is large; ordinary reads never load it.
const { cover: _cover, coverMime: _coverMime, ...bookColumns } = getTableColumns(booksTable);

function counts(analysis: unknown) {
  const a = analysis as { concepts_locked_in?: unknown[]; concepts_missed?: unknown[] } | null;
  return { lockedCount: a?.concepts_locked_in?.length ?? 0, missedCount: a?.concepts_missed?.length ?? 0 };
}

const readColumns = {
  id: readingSessionsTable.id, chapterId: readingSessionsTable.chapterId,
  pageFrom: readingSessionsTable.pageFrom, pageTo: readingSessionsTable.pageTo, pageCount: readingSessionsTable.pageCount,
  startedAt: readingSessionsTable.startedAt, endedAt: readingSessionsTable.endedAt,
};

/** Progress through one book, with the reach after each finished session. */
export async function bookProgress(bookId: number) {
  const [[book], chapters, read] = await Promise.all([
    db.select({ source: booksTable.source, totalPages: booksTable.totalPages }).from(booksTable).where(eq(booksTable.id, bookId)),
    db.select({ id: chaptersTable.id }).from(chaptersTable).where(eq(chaptersTable.bookId, bookId)),
    db.select(readColumns).from(readingSessionsTable)
      .where(and(eq(readingSessionsTable.bookId, bookId), eq(readingSessionsTable.status, "read"))),
  ]);
  const rows: ReadRow[] = read;
  return { ...progressSteps(book?.source ?? "example", book?.totalPages ?? null, chapters.length, rows), days: daysReading(rows) };
}

// Open Library knows the usual length of most published books. A guess the reader can correct.
async function lookUpPages(title: string, author: string): Promise<number | null> {
  try {
    const query = new URLSearchParams({ title, limit: "1", fields: "number_of_pages_median" });
    if (author) query.set("author", author);
    const response = await fetch(`https://openlibrary.org/search.json?${query}`, { signal: AbortSignal.timeout(3500) });
    if (!response.ok) return null;
    const pages = ((await response.json()) as { docs?: Array<{ number_of_pages_median?: number }> }).docs?.[0]?.number_of_pages_median;
    return typeof pages === "number" && pages >= 10 && pages <= 20000 ? Math.round(pages) : null;
  } catch { return null; }
}

async function bookshelf() {
  const [books, chapters, sessions] = await Promise.all([
    db.select({ ...bookColumns, hasCover: sql<boolean>`${booksTable.cover} is not null` }).from(booksTable).orderBy(booksTable.id),
    db.select({ id: chaptersTable.id, bookId: chaptersTable.bookId }).from(chaptersTable),
    db.select({ ...readColumns, bookId: readingSessionsTable.bookId,
      durationSeconds: readingSessionsTable.durationSeconds, analysis: readingSessionsTable.analysis })
      .from(readingSessionsTable).where(eq(readingSessionsTable.status, "read")),
  ]);
  return books.map((book) => {
    const count = chapters.filter((c) => c.bookId === book.id).length;
    const steps = progressSteps(book.source, book.totalPages, count, sessions.filter((s) => s.bookId === book.id));
    return {
    ...book,
    totalPages: steps.unit === "pages" ? steps.total : null,
    progress: { unit: steps.unit, total: steps.total, reached: steps.steps.at(-1)?.reach ?? 0 },
    chapterCount: chapters.filter((c) => c.bookId === book.id).length,
    completedChapters: new Set(sessions.filter((s) => s.bookId === book.id).map((s) => s.chapterId)).size,
    totalSeconds: sessions.filter((s) => s.bookId === book.id).reduce((total, s) => total + s.durationSeconds, 0),
    readingCount: sessions.filter((s) => s.bookId === book.id).length,
    daysReading: daysReading(sessions.filter((s) => s.bookId === book.id)),
    lockedCount: sessions.filter((s) => s.bookId === book.id).reduce((total, s) => total + counts(s.analysis).lockedCount, 0),
    };
  });
}

async function sessionResult(id: number) {
  const [session] = await db.select({
    id: readingSessionsTable.id, bookId: readingSessionsTable.bookId,
    chapterId: readingSessionsTable.chapterId, chapterTitle: chaptersTable.title,
    startedAt: readingSessionsTable.startedAt, endedAt: readingSessionsTable.endedAt,
    durationSeconds: readingSessionsTable.durationSeconds, status: readingSessionsTable.status,
    explanationStatus: readingSessionsTable.explanationStatus,
    source: readingSessionsTable.source, captureId: readingSessionsTable.captureId,
    analysis: readingSessionsTable.analysis, pageFrom: readingSessionsTable.pageFrom, pageTo: readingSessionsTable.pageTo,
  }).from(readingSessionsTable).innerJoin(chaptersTable, eq(chaptersTable.id, readingSessionsTable.chapterId))
    .where(eq(readingSessionsTable.id, id));
  return session ? { ...session, ...counts(session.analysis), number: await sessionNumber(session.bookId, session.id), startedAt: session.startedAt.toISOString(), endedAt: session.endedAt?.toISOString() ?? null } : null;
}

router.get("/books", async (_req, res): Promise<void> => {
  res.json(ListBooksResponse.parse(await bookshelf()));
});

router.post("/books", async (req, res): Promise<void> => {
  const parsed = CreatePersonalBookBody.safeParse(req.body);
  if (!parsed.success || !parsed.data.title.trim()) {
    res.status(400).json({ error: "Enter the title of your book." }); return;
  }
  const totalPages = parsed.data.totalPages ?? await lookUpPages(parsed.data.title.trim(), parsed.data.author.trim());
  const [book] = await db.insert(booksTable).values({
    title: parsed.data.title.trim(), author: parsed.data.author.trim(), totalPages,
    description: "Your pages and the ideas you take from them.",
    category: "Your book", source: "personal", gutenbergId: null,
  }).returning();
  res.status(201).json(CreatePersonalBookResponse.parse({
    ...book, chapterCount: 0, completedChapters: 0, totalSeconds: 0, readingCount: 0, lockedCount: 0, hasCover: false, daysReading: 0,
    progress: { unit: "pages", total: book!.totalPages, reached: 0 },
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
    sessions: sessions.map((s) => ({ ...s, ...counts(s.analysis), number: sessions.filter((other) => other.id <= s.id).length,
      chapterTitle: chapters.find((c) => c.id === s.chapterId)!.title,
      startedAt: s.startedAt.toISOString(), endedAt: s.endedAt?.toISOString() ?? null,
    })),
  }));
});

router.post("/books/:id/cover", async (req, res): Promise<void> => {
  const params = SetBookCoverParams.safeParse(req.params);
  const body = SetBookCoverBody.safeParse(req.body);
  if (!params.success || !body.success) { res.status(400).json({ error: "Choose a cover photo." }); return; }
  try { validatePagePhoto(body.data.dataUrl); } catch (error) {
    res.status(400).json({ error: error instanceof SessionError ? error.message : "That photo could not be used." }); return;
  }
  const [, mime, data] = /^data:(image\/[a-z]+);base64,(.+)$/.exec(body.data.dataUrl)!;
  const [saved] = await db.update(booksTable).set({ cover: data, coverMime: mime })
    .where(eq(booksTable.id, params.data.id)).returning({ id: booksTable.id });
  if (!saved) { res.status(404).json({ error: "Book not found" }); return; }
  res.json((await bookshelf()).find((b) => b.id === saved.id));
});

router.post("/books/:id/rating", async (req, res): Promise<void> => {
  const params = RateBookParams.safeParse(req.params);
  const body = RateBookBody.safeParse(req.body);
  if (!params.success || !body.success) { res.status(400).json({ error: "Choose a rating from one to five." }); return; }
  const [saved] = await db.update(booksTable).set({ rating: body.data.rating })
    .where(eq(booksTable.id, params.data.id)).returning({ id: booksTable.id });
  if (!saved) { res.status(404).json({ error: "Book not found" }); return; }
  res.json((await bookshelf()).find((b) => b.id === saved.id));
});

router.post("/books/:id/pages", async (req, res): Promise<void> => {
  const params = RateBookParams.safeParse(req.params);
  const body = SetBookPagesBody.safeParse(req.body);
  if (!params.success || !body.success) { res.status(400).json({ error: "Enter the number of pages in your copy." }); return; }
  const [saved] = await db.update(booksTable).set({ totalPages: body.data.totalPages })
    .where(eq(booksTable.id, params.data.id)).returning({ id: booksTable.id });
  if (!saved) { res.status(404).json({ error: "Book not found" }); return; }
  res.json((await bookshelf()).find((b) => b.id === saved.id));
});

router.get("/books/:id/cover", async (req, res): Promise<void> => {
  const params = SetBookCoverParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: "Invalid book ID" }); return; }
  const [book] = await db.select({ cover: booksTable.cover, mime: booksTable.coverMime }).from(booksTable).where(eq(booksTable.id, params.data.id));
  if (!book?.cover) { res.status(404).json({ error: "This book has no cover photo." }); return; }
  res.set({ "Content-Type": book.mime ?? "image/jpeg", "Cache-Control": "private, max-age=60" }).send(Buffer.from(book.cover, "base64"));
});

router.get("/chapters/:id", async (req, res): Promise<void> => {
  const parsed = GetChapterParams.safeParse(req.params);
  if (!parsed.success) { res.status(400).json({ error: "Invalid chapter ID" }); return; }
  const [row] = await db.select({ chapter: chaptersTable, book: { id: booksTable.id, title: booksTable.title, author: booksTable.author, source: booksTable.source } })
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

/** What a shared book link previews as. */
export async function bookPreview(id: number) {
  return (await bookshelf()).find((b) => b.id === id) ?? null;
}

export default router;
