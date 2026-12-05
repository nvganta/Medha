import { and, eq, isNull, sql } from "drizzle-orm";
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
  // Sessions saved before page tracking: count the photos they were made from,
  // so progress has something to go on. Never overwrites a count already set.
  await db.execute(sql`
    update reading_sessions s set page_count = jsonb_array_length(c.pages)
    from page_captures c
    where c.session_id = s.id and s.page_count = 0 and jsonb_typeof(c.pages) = 'array'`);
}
