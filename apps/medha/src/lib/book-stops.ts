import type { BookDetail } from "@workspace/api-client-react";
import type { Stop } from "@/components/route-map";
import type { BookCardData } from "@/lib/card-image";
import { readingMinutes } from "@/lib/format";

/** The stops on a book's route: its chapters, or for your own book, each reading you brought. */
export function bookStops({ book, chapters, sessions }: BookDetail): Stop[] {
  if (book.source === "personal") {
    return [...sessions].sort((a, b) => +new Date(a.startedAt) - +new Date(b.startedAt)).map((s) => ({
      key: `s${s.id}`, label: s.chapterTitle, done: s.status === "read", href: `/sessions/${s.id}`,
      note: s.explanationStatus === "complete" ? `${s.lockedCount} locked in${s.missedCount ? `, ${s.missedCount} to get` : ""}` : s.status === "read" ? "Read, not explained yet" : "Not read yet",
    }));
  }
  const locked = new Map<number, number>();
  for (const s of sessions) locked.set(s.chapterId, Math.max(locked.get(s.chapterId) ?? 0, s.lockedCount));
  return chapters.map((c) => ({
    key: c.id, label: c.title, done: c.completed, href: `/read/${c.id}`,
    note: c.completed ? (locked.get(c.id) ? `${locked.get(c.id)} locked in` : "Read") : `${readingMinutes(c.wordCount)} min`,
  }));
}

export function bookCardData(detail: BookDetail): BookCardData {
  const { book } = detail;
  return {
    bookId: book.id, title: book.title, author: book.author, hasCover: book.hasCover, rating: book.rating,
    daysReading: book.daysReading, lockedCount: book.lockedCount,
    unit: book.source === "personal" ? "readings" : "chapters",
    stops: bookStops(detail).map(({ label, done }) => ({ label, done })),
  };
}
