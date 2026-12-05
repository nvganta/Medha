import { Router, type IRouter } from "express";
import { desc, eq, sql } from "drizzle-orm";
import { db, booksTable, readingSessionsTable } from "@workspace/db";
import { GetActivityResponse, SetGoalBody, SetGoalResponse } from "@workspace/api-zod";
import { computeActivity, rememberOffset, saveGoal } from "../lib/activity";
import { loadShareCard } from "./cards";
import { bookProgress } from "./books";

const router: IRouter = Router();

router.get("/activity", async (req, res): Promise<void> => {
  const tz = Number(req.query.tz);
  if (Number.isInteger(tz) && Math.abs(tz) <= 900) rememberOffset(tz);
  const activity = await computeActivity();
  const newest = [...activity.sessions].reverse().slice(0, 20);
  const feed = (await Promise.all(newest.map((s) => loadShareCard(s.id, activity)))).filter((card) => card !== null);

  // The book to carry on with: the one most recently touched by any session.
  const [latest] = await db.select({ bookId: readingSessionsTable.bookId }).from(readingSessionsTable)
    .orderBy(desc(readingSessionsTable.id)).limit(1);
  let current = null;
  if (latest) {
    const [[book], progress, [count]] = await Promise.all([
      db.select({ id: booksTable.id, title: booksTable.title, author: booksTable.author, source: booksTable.source,
        hasCover: sql<boolean>`${booksTable.cover} is not null` }).from(booksTable).where(eq(booksTable.id, latest.bookId)),
      bookProgress(latest.bookId),
      db.select({ n: sql<number>`count(*)::int` }).from(readingSessionsTable).where(eq(readingSessionsTable.bookId, latest.bookId)),
    ]);
    if (book) {
      current = {
        bookId: book.id, title: book.title, author: book.author, hasCover: book.hasCover, source: book.source,
        progress: { unit: progress.unit, total: progress.total, reached: progress.steps.at(-1)?.reach ?? 0 },
        nextSession: (count?.n ?? 0) + 1,
      };
    }
  }
  res.setHeader("Cache-Control", "no-store");
  res.json(GetActivityResponse.parse({
    feed, streak: activity.streak, week: activity.week, totals: activity.totals,
    records: activity.records, badges: activity.badges, current,
  }));
});

router.post("/goal", async (req, res): Promise<void> => {
  const body = SetGoalBody.safeParse(req.body);
  if (!body.success) { res.status(400).json({ error: "Choose sessions or pages, and a number above zero." }); return; }
  res.json(SetGoalResponse.parse(await saveGoal(body.data)));
});

export default router;
