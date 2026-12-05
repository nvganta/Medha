import { pgTable, integer, serial, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";

export const booksTable = pgTable("books", {
  id: integer("id").primaryKey(),
  title: text("title").notNull(),
  author: text("author").notNull(),
  description: text("description").notNull(),
  category: text("category").notNull(),
  gutenbergId: integer("gutenberg_id").notNull(),
});

export const chaptersTable = pgTable("chapters", {
  id: integer("id").primaryKey(),
  bookId: integer("book_id").notNull().references(() => booksTable.id),
  number: integer("number").notNull(),
  title: text("title").notNull(),
  text: text("text").notNull(),
  wordCount: integer("word_count").notNull(),
});

export const readingSessionsTable = pgTable("reading_sessions", {
  id: serial("id").primaryKey(),
  bookId: integer("book_id").notNull().references(() => booksTable.id),
  chapterId: integer("chapter_id").notNull().references(() => chaptersTable.id),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
  endedAt: timestamp("ended_at", { withTimezone: true }),
  durationSeconds: integer("duration_seconds").notNull().default(0),
  status: text("status").notNull().default("reading"),
  activeChapterId: integer("active_chapter_id"),
}, (table) => [uniqueIndex("one_active_reading_per_chapter").on(table.activeChapterId)]);

export const insertBookSchema = createInsertSchema(booksTable);
export const insertChapterSchema = createInsertSchema(chaptersTable);
export const insertReadingSessionSchema = createInsertSchema(readingSessionsTable).omit({ id: true, startedAt: true });
export type Book = typeof booksTable.$inferSelect;
export type Chapter = typeof chaptersTable.$inferSelect;
export type ReadingSession = typeof readingSessionsTable.$inferSelect;
