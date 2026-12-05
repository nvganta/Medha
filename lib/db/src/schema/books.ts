import { pgTable, pgSequence, integer, serial, text, timestamp, uniqueIndex, jsonb } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { sql } from "drizzle-orm";

// Seeded examples use explicit small IDs. Separate database sequences reserve
// new IDs without touching or renumbering any existing records.
export const personalBookIds = pgSequence("medha_book_ids", { startWith: 1000 });
export const capturedChapterIds = pgSequence("medha_chapter_ids", { startWith: 1000 });

export const booksTable = pgTable("books", {
  id: integer("id").primaryKey().default(sql`nextval('medha_book_ids')`),
  title: text("title").notNull(),
  author: text("author").notNull(),
  description: text("description").notNull(),
  category: text("category").notNull(),
  gutenbergId: integer("gutenberg_id"),
  source: text("source").notNull().default("example"),
  cover: text("cover"), // base64 photo of the reader's own copy
  coverMime: text("cover_mime"),
  totalPages: integer("total_pages"), // length of the reader's edition, for progress
  rating: integer("rating"), // the reader's own 1-5 rating, shown publicly
});

export const chaptersTable = pgTable("chapters", {
  id: integer("id").primaryKey().default(sql`nextval('medha_chapter_ids')`),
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
  source: text("source").notNull().default("reader"),
  captureId: text("capture_id"),
  activeChapterId: integer("active_chapter_id"),
  explanationStatus: text("explanation_status").notNull().default("idle"),
  explanationError: text("explanation_error"),
  conversationId: text("conversation_id"),
  attemptId: text("explanation_attempt_id"),
  agentId: text("explanation_agent_id"),
  transcript: jsonb("transcript").notNull().default([]),
  analysis: jsonb("analysis"),
  processingAt: timestamp("analysis_processing_at", { withTimezone: true }),
  primer: jsonb("primer"),
  primerStatus: text("primer_status").notNull().default("idle"),
  primerError: text("primer_error"),
  primerProcessingAt: timestamp("primer_processing_at", { withTimezone: true }),
  recalledAt: timestamp("recalled_at", { withTimezone: true }),
  pageFrom: integer("page_from"), // printed page numbers covered by this session, when known
  pageTo: integer("page_to"),
  pageCount: integer("page_count").notNull().default(0), // photos brought, the fallback when numbers are unknown
  cardStatus: text("card_status").notNull().default("idle"),
  cardError: text("card_error"),
  cardProcessingAt: timestamp("card_processing_at", { withTimezone: true }),
}, (table) => [
  uniqueIndex("one_active_reading_per_chapter").on(table.activeChapterId),
  uniqueIndex("one_session_per_conversation").on(table.conversationId),
]);

// Kept apart from reading_sessions so ordinary session reads never load image bytes.
export const sessionCardsTable = pgTable("session_cards", {
  sessionId: integer("session_id").primaryKey().references(() => readingSessionsTable.id),
  image: text("image").notNull(), // base64
  mime: text("mime").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// One shared workspace, so settings are a small key-value table.
export const settingsTable = pgTable("settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
});

export const insertBookSchema = createInsertSchema(booksTable);
export const insertChapterSchema = createInsertSchema(chaptersTable);
export const insertReadingSessionSchema = createInsertSchema(readingSessionsTable).omit({ id: true, startedAt: true });
export type Book = typeof booksTable.$inferSelect;
export type Chapter = typeof chaptersTable.$inferSelect;
export type ReadingSession = typeof readingSessionsTable.$inferSelect;
