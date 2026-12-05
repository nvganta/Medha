import { and, eq, sql } from "drizzle-orm";
import { db, booksTable, chaptersTable, readingSessionsTable } from "@workspace/db";
import { GetSessionResponse } from "@workspace/api-zod";

export async function loadReadingSession(id: number) {
  await db.update(readingSessionsTable).set({
    primerStatus: "failed", primerProcessingAt: null,
    primerError: "Context preparation was interrupted. Your pages are saved; please retry.",
  }).where(and(eq(readingSessionsTable.id, id), eq(readingSessionsTable.primerStatus, "processing"),
    sql`${readingSessionsTable.primerProcessingAt} < now() - interval '2 minutes'`));
  const [row] = await db.select({ session: readingSessionsTable, chapter: chaptersTable, book: { id: booksTable.id, title: booksTable.title, author: booksTable.author, source: booksTable.source } })
    .from(readingSessionsTable)
    .innerJoin(chaptersTable, eq(chaptersTable.id, readingSessionsTable.chapterId))
    .innerJoin(booksTable, eq(booksTable.id, readingSessionsTable.bookId))
    .where(eq(readingSessionsTable.id, id));
  return row ? { ...row, number: await sessionNumber(row.session.bookId, row.session.id) } : row;
}

/** A session's place among the sessions of its book: Session 1, Session 2, ... */
export async function sessionNumber(bookId: number, id: number) {
  const [count] = await db.select({ n: sql<number>`count(*)::int` }).from(readingSessionsTable)
    .where(and(eq(readingSessionsTable.bookId, bookId), sql`${readingSessionsTable.id} <= ${id}`));
  return count?.n ?? 1;
}

export function sessionDetail(row: NonNullable<Awaited<ReturnType<typeof loadReadingSession>>>) {
  const { session, chapter, book } = row;
  return GetSessionResponse.parse({
    session: {
      ...session, chapterTitle: chapter.title, number: row.number,
      lockedCount: (session.analysis as { concepts_locked_in?: unknown[] } | null)?.concepts_locked_in?.length ?? 0,
      missedCount: (session.analysis as { concepts_missed?: unknown[] } | null)?.concepts_missed?.length ?? 0,
      startedAt: session.startedAt.toISOString(), endedAt: session.endedAt?.toISOString() ?? null,
    },
    bookTitle: book.title,
    conversationId: session.conversationId,
    transcript: session.transcript,
    analysis: session.analysis,
    explanationError: session.explanationError,
    primer: session.primer,
    primerStatus: session.primerStatus,
    primerError: session.primerError,
    cardStatus: session.cardStatus,
    cardError: session.cardError,
  });
}
