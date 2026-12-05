import { pgTable, text, integer, jsonb, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { booksTable, readingSessionsTable } from "./books";

export const capturesTable = pgTable("page_captures", {
  id: text("id").primaryKey(),
  bookId: integer("book_id").notNull().references(() => booksTable.id),
  title: text("title").notNull().default(""),
  pages: jsonb("pages").notNull().default([]),
  status: text("status").notNull().default("draft"),
  extractionStatus: text("extraction_status").notNull().default("idle"),
  error: text("error"),
  processingAt: timestamp("processing_at", { withTimezone: true }),
  sessionId: integer("session_id").references(() => readingSessionsTable.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertCaptureSchema = createInsertSchema(capturesTable).omit({ createdAt: true, updatedAt: true });
export type PageCaptureRow = typeof capturesTable.$inferSelect;
