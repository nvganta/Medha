// Streak, weekly goal, records and badges. Only sessions that were read AND explained
// back count, so the numbers reward understanding rather than photographing pages.
import { and, eq, isNotNull } from "drizzle-orm";
import { db, booksTable, chaptersTable, readingSessionsTable, settingsTable } from "@workspace/db";
import { progressSteps } from "./progress";

export type Goal = { unit: "sessions" | "pages"; target: number };
const DEFAULT_GOAL: Goal = { unit: "sessions", target: 4 };
const DAY = 86_400_000;

// The reader's clock, as minutes behind UTC (what the browser reports). One shared
// workspace, so the last value seen is used wherever a request does not carry one.
let offsetMinutes = 0;
export function rememberOffset(value: number | undefined) { if (typeof value === "number" && Number.isFinite(value)) offsetMinutes = value; }
const localDay = (date: Date) => Math.floor((date.getTime() - offsetMinutes * 60_000) / DAY);

export async function readGoal(): Promise<Goal> {
  const [row] = await db.select().from(settingsTable).where(eq(settingsTable.key, "weekly_goal"));
  const value = row?.value as Partial<Goal> | undefined;
  return value && (value.unit === "sessions" || value.unit === "pages") && typeof value.target === "number" && value.target > 0
    ? { unit: value.unit, target: value.target } : DEFAULT_GOAL;
}
export async function saveGoal(goal: Goal) {
  await db.insert(settingsTable).values({ key: "weekly_goal", value: goal })
    .onConflictDoUpdate({ target: settingsTable.key, set: { value: goal } });
  return goal;
}

const BADGES = [
  { id: "first", name: "First session", how: "Read something and explain it back." },
  { id: "streak3", name: "Three days running", how: "Explain a session three days in a row." },
  { id: "streak7", name: "A full week", how: "Explain a session seven days in a row." },
  { id: "sessions5", name: "Five sessions", how: "Finish and explain five sessions." },
  { id: "sessions10", name: "Ten sessions", how: "Finish and explain ten sessions." },
  { id: "ideas10", name: "Ten ideas kept", how: "Have ten ideas stick across your sessions." },
  { id: "ideas25", name: "Twenty-five ideas kept", how: "Have twenty-five ideas stick across your sessions." },
  { id: "pages50", name: "Fifty pages", how: "Read and explain fifty pages of your own books." },
  { id: "pages100", name: "A hundred pages", how: "Read and explain a hundred pages of your own books." },
  { id: "clean", name: "Nothing missed", how: "Explain a session with nothing left to look at again." },
  { id: "recall", name: "Came back to it", how: "Recall an earlier session before starting the next." },
  { id: "book", name: "Finished a book", how: "Reach the last page or chapter of a book." },
] as const;

export async function computeActivity() {
  const [rows, books, chapters, goal] = await Promise.all([
    db.select({
      id: readingSessionsTable.id, bookId: readingSessionsTable.bookId, chapterId: readingSessionsTable.chapterId,
      startedAt: readingSessionsTable.startedAt, endedAt: readingSessionsTable.endedAt,
      durationSeconds: readingSessionsTable.durationSeconds, analysis: readingSessionsTable.analysis,
      pageFrom: readingSessionsTable.pageFrom, pageTo: readingSessionsTable.pageTo, pageCount: readingSessionsTable.pageCount,
      recalledAt: readingSessionsTable.recalledAt,
    }).from(readingSessionsTable)
      .where(and(eq(readingSessionsTable.status, "read"), isNotNull(readingSessionsTable.analysis))),
    db.select({ id: booksTable.id, source: booksTable.source, totalPages: booksTable.totalPages }).from(booksTable),
    db.select({ id: chaptersTable.id, bookId: chaptersTable.bookId }).from(chaptersTable),
    readGoal(),
  ]);
  const personal = new Set(books.filter((b) => b.source === "personal").map((b) => b.id));
  const sessions = rows.map((row) => {
    const analysis = row.analysis as { concepts_locked_in?: unknown[]; concepts_missed?: unknown[] } | null;
    const pages = !personal.has(row.bookId) ? 0
      : row.pageFrom && row.pageTo ? Math.max(1, row.pageTo - row.pageFrom + 1) : Math.max(1, row.pageCount);
    const when = row.endedAt ?? row.startedAt;
    return { ...row, when, day: localDay(when), pages, ideas: analysis?.concepts_locked_in?.length ?? 0, missed: analysis?.concepts_missed?.length ?? 0 };
  }).sort((a, b) => a.when.getTime() - b.when.getTime() || a.id - b.id);

  // The session at which each book's last page or chapter was reached.
  const finishedAt = new Map<number, number>();
  for (const book of books) {
    const mine = sessions.filter((s) => s.bookId === book.id);
    if (!mine.length) continue;
    const steps = progressSteps(book.source, book.totalPages, chapters.filter((c) => c.bookId === book.id).length, mine);
    const done = steps.total ? steps.steps.find((step) => step.reach >= steps.total!) : undefined;
    if (done) finishedAt.set(done.id, book.id);
  }

  // Replay the sessions in order, noting the moment each badge is first earned.
  const earnedAt = new Map<string, { sessionId: number | null; at: Date }>();
  const bySession = new Map<number, string[]>();
  const award = (id: string, sessionId: number | null, at: Date) => {
    if (earnedAt.has(id)) return;
    earnedAt.set(id, { sessionId, at });
    if (sessionId) bySession.set(sessionId, [...(bySession.get(sessionId) ?? []), BADGES.find((b) => b.id === id)!.name]);
  };
  let run = 0, longest = 0, lastDay: number | null = null, count = 0, ideas = 0, pages = 0;
  for (const s of sessions) {
    if (lastDay === null || s.day > lastDay + 1) run = 1;
    else if (s.day === lastDay + 1) run += 1;
    lastDay = s.day; longest = Math.max(longest, run);
    count += 1; ideas += s.ideas; pages += s.pages;
    award("first", s.id, s.when);
    if (run >= 3) award("streak3", s.id, s.when);
    if (run >= 7) award("streak7", s.id, s.when);
    if (count >= 5) award("sessions5", s.id, s.when);
    if (count >= 10) award("sessions10", s.id, s.when);
    if (ideas >= 10) award("ideas10", s.id, s.when);
    if (ideas >= 25) award("ideas25", s.id, s.when);
    if (pages >= 50) award("pages50", s.id, s.when);
    if (pages >= 100) award("pages100", s.id, s.when);
    if (s.missed === 0 && s.ideas > 0) award("clean", s.id, s.when);
    if (finishedAt.has(s.id)) award("book", s.id, s.when);
  }
  const recalled = sessions.filter((s) => s.recalledAt).sort((a, b) => a.recalledAt!.getTime() - b.recalledAt!.getTime())[0];
  if (recalled) award("recall", null, recalled.recalledAt!);

  const today = localDay(new Date());
  const current = lastDay !== null && lastDay >= today - 1 ? run : 0;
  // Monday-first week in the reader's own time.
  const weekday = (((today + 3) % 7) + 7) % 7; // day 0 (1 Jan 1970) was a Thursday
  const monday = today - weekday;
  const thisWeek = sessions.filter((s) => s.day >= monday && s.day <= monday + 6);
  const days = Array.from({ length: 7 }, (_, i) => thisWeek.some((s) => s.day === monday + i));

  // Records only mean something once there is more than one session to compare.
  const records: Array<{ id: string; label: string; value: string; sessionId: number | null }> = [];
  const best = <T,>(list: T[], score: (item: T) => number) => list.reduce<T | null>((top, item) => (score(item) > (top ? score(top) : 0) ? item : top), null);
  const mostIdeas = best(sessions, (s) => s.ideas);
  if (mostIdeas) records.push({ id: "ideas", label: "Most ideas kept in a session", value: String(mostIdeas.ideas), sessionId: mostIdeas.id });
  const mostPages = best(sessions, (s) => s.pages);
  if (mostPages) records.push({ id: "pages", label: "Most pages in a session", value: String(mostPages.pages), sessionId: mostPages.id });
  const longestRead = best(sessions, (s) => s.durationSeconds);
  if (longestRead && longestRead.durationSeconds >= 60) records.push({ id: "time", label: "Longest read", value: `${Math.round(longestRead.durationSeconds / 60)} min`, sessionId: longestRead.id });
  if (longest > 0) records.push({ id: "streak", label: "Longest streak", value: `${longest} ${longest === 1 ? "day" : "days"}`, sessionId: null });
  if (sessions.length > 1) {
    for (const record of records) {
      if (record.sessionId) bySession.set(record.sessionId, [...(bySession.get(record.sessionId) ?? []), `Record: ${record.label.toLowerCase()}`]);
    }
  }

  return {
    sessions,
    streak: { current, longest, activeToday: lastDay === today },
    week: { days, today: weekday, sessions: thisWeek.length, pages: thisWeek.reduce((n, s) => n + s.pages, 0), goal },
    totals: { sessions: count, ideas, pages, seconds: sessions.reduce((n, s) => n + s.durationSeconds, 0), booksFinished: new Set(finishedAt.values()).size },
    records,
    badges: BADGES.map((badge) => ({
      ...badge, earnedAt: earnedAt.get(badge.id)?.at.toISOString() ?? null, sessionId: earnedAt.get(badge.id)?.sessionId ?? null,
    })),
    earnedBySession: bySession,
  };
}
