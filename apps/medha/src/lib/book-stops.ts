import type { BookDetail } from "@workspace/api-client-react";
import type { Stop } from "@/components/route-map";
import type { BookCardData } from "@/lib/card-image";
import { readingMinutes } from "@/lib/format";

type Numbered = { number: number; chapterTitle: string; pageFrom: number | null; pageTo: number | null };
/** "Session 2", or the name the reader gave it. */
export const sessionName = (s: Numbered) => (/^(Reading|Session) \d+$/.test(s.chapterTitle) ? `Session ${s.number}` : `Session ${s.number}: ${s.chapterTitle}`);
export const pageRange = (s: Pick<Numbered, "pageFrom" | "pageTo">) => (s.pageFrom && s.pageTo ? (s.pageFrom === s.pageTo ? `page ${s.pageFrom}` : `pages ${s.pageFrom}–${s.pageTo}`) : null);

/** The stops on a book's route: its chapters, or for your own book, each reading you brought. */
export function bookStops({ book, chapters, sessions }: BookDetail): Stop[] {
  if (book.source === "personal") {
    return [...sessions].sort((a, b) => +new Date(a.startedAt) - +new Date(b.startedAt)).map((s) => ({
      key: `s${s.id}`, label: sessionName(s), done: s.status === "read", href: `/sessions/${s.id}`,
      note: [pageRange(s), s.explanationStatus === "complete" ? `${s.lockedCount} ${s.lockedCount === 1 ? "idea" : "ideas"} stuck` : s.status === "read" ? "read, not explained yet" : "not read yet"].filter(Boolean).join(", "),
    }));
  }
  const locked = new Map<number, number>();
  for (const s of sessions) locked.set(s.chapterId, Math.max(locked.get(s.chapterId) ?? 0, s.lockedCount));
  return chapters.map((c) => ({
    key: c.id, label: c.title, done: c.completed, href: `/read/${c.id}`,
    note: c.completed ? (locked.get(c.id) ? `${locked.get(c.id)} ${locked.get(c.id) === 1 ? "idea" : "ideas"} stuck` : "Read") : `${readingMinutes(c.wordCount)} min`,
  }));
}

export function bookCardData(detail: BookDetail): BookCardData {
  const { book } = detail;
  const done = bookStops(detail).filter((stop) => stop.done);
  return {
    bookId: book.id, title: book.title, author: book.author, hasCover: book.hasCover, rating: book.rating,
    daysReading: book.daysReading, sessionCount: book.readingCount, progress: book.progress,
    lastLabel: done.at(-1)?.label ?? null,
  };
}
