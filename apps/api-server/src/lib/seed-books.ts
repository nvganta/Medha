import { readFile } from "node:fs/promises";
import { db, booksTable, chaptersTable } from "@workspace/db";
import { logger } from "./logger";

const sources = [
  { id: 1, title: "Meditations", author: "Marcus Aurelius", category: "Philosophy", gutenbergId: 2680, file: "meditations.txt", description: "A Roman emperor's private reflections on living with purpose, clarity, and a steady mind.", pattern: /^THE (?:FIRST|SECOND|THIRD|FOURTH|FIFTH|SIXTH|SEVENTH|EIGHTH|NINTH|TENTH|ELEVENTH|TWELFTH) BOOK$/gm, end: "\nAPPENDIX", count: 12 },
  { id: 2, title: "The Art of War", author: "Sun Tzu", category: "Strategy", gutenbergId: 132, file: "art-of-war.txt", description: "Ancient wisdom on strategy, preparation, and knowing when not to fight. Translated with commentary by Lionel Giles.", pattern: /^Chapter [IVX]+\. [A-ZŒ][A-ZŒ ,—-]+$/gm, end: "*** END OF", count: 13 },
  { id: 3, title: "The Autobiography of Benjamin Franklin", author: "Benjamin Franklin", category: "Autobiography", gutenbergId: 20203, file: "franklin.txt", description: "The candid story of a printer, thinker, and inventor, told in his own words. Edited by Frank Woodworth Pine.", pattern: /^[IVX]+\n\n[A-Z][A-Z '\n-]+(?=\n\n)/gm, end: "\nAPPENDIX", count: 19 },
];

export async function seedBooks() {
  // Corpus ships with the app: startup never depends on Gutenberg availability.
  // All three files retain their original Gutenberg license and source metadata.
  for (const source of sources) {
    const raw = (await readFile(new URL(`../data/${source.file}`, import.meta.url), "utf8")).replace(/\r/g, "");
    const matches = [...raw.matchAll(source.pattern)];
    if (matches.length !== source.count) {
      throw new Error(`Expected ${source.count} chapters for ${source.title}, found ${matches.length}`);
    }
    const { id, title, author, category, gutenbergId, description } = source;
    await db.transaction(async (tx) => {
      await tx.insert(booksTable).values({ id, title, author, category, gutenbergId, description }).onConflictDoNothing();
      for (let i = 0; i < matches.length; i++) {
        const match = matches[i]!;
        const from = match.index! + match[0].length;
        const to = matches[i + 1]?.index ?? raw.indexOf(source.end, from);
        if (to < from) throw new Error(`Missing chapter boundary in ${source.title}`);
        const text = raw.slice(from, to).trim();
        const chapterTitle = source.id === 1 ? `Book ${i + 1}` :
          match[0].replace(/^Chapter [IVX]+\.\s*|^[IVX]+\n\n/, "").replace(/\s+/g, " ").trim()
            .toLowerCase().replace(/(^|\s)\S/g, (letter) => letter.toUpperCase());
        await tx.insert(chaptersTable).values({
          id: source.id * 100 + i + 1, bookId: id, number: i + 1,
          title: chapterTitle, text, wordCount: text.split(/\s+/).length,
        }).onConflictDoNothing();
      }
    });
  }
  logger.info("Three public-domain books are ready");
}
