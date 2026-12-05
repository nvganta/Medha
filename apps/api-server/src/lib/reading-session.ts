import { and, eq, sql } from "drizzle-orm";
import { db, booksTable, chaptersTable, readingSessionsTable } from "@workspace/db";
import { GetSessionResponse } from "@workspace/api-zod";

export async function loadReadingSession(id: number) {
  await db.update(readingSessionsTable).set({
    primerStatus: "failed", primerProcessingAt: null,
    primerError: "Context preparation was interrupted. Your pages are saved; please retry.",
  }).where(and(eq(readingSessionsTable.id, id), eq(readingSessionsTable.primerStatus, "processing"),
    sql`${readingSessionsTable.primerProcessingAt} < now() - interval '2 minutes'`));
  const [row] = await db.select({ session: readingSessionsTable, chapter: chaptersTable, book: booksTable })
    .from(readingSessionsTable)
    .innerJoin(chaptersTable, eq(chaptersTable.id, readingSessionsTable.chapterId))
    .innerJoin(booksTable, eq(booksTable.id, readingSessionsTable.bookId))
    .where(eq(readingSessionsTable.id, id));
  return row;
}

export function sessionDetail(row: NonNullable<Awaited<ReturnType<typeof loadReadingSession>>>) {
  const { session, chapter, book } = row;
  return GetSessionResponse.parse({
    session: {
      ...session, chapterTitle: chapter.title,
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
