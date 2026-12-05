import { eq } from "drizzle-orm";
import { db, booksTable, chaptersTable, readingSessionsTable } from "@workspace/db";
import { GetSessionResponse } from "@workspace/api-zod";

export async function loadReadingSession(id: number) {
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
  });
}
