import { and, eq, isNull } from "drizzle-orm";
import { db, readingSessionsTable } from "@workspace/db";

// Old upload confirmation marked pages read without an explicit reading action.
// Repair only untouched, zero-duration legacy uploads; never alter conversations,
// transcripts, analyses, timed ebook readings, or new readings with saved context.
export async function repairLegacyUploadStatus() {
  await db.update(readingSessionsTable).set({ status: "prepared", endedAt: null })
    .where(and(
      eq(readingSessionsTable.source, "pages"), eq(readingSessionsTable.status, "read"),
      eq(readingSessionsTable.durationSeconds, 0), isNull(readingSessionsTable.conversationId),
      isNull(readingSessionsTable.analysis), isNull(readingSessionsTable.primer),
    ));
}
