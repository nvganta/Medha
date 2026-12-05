// How far a reader has got through a book, one finished session at a time.
// Your own book is measured in pages; a built-in book in chapters.
export type ReadRow = {
  id: number; chapterId: number; pageFrom: number | null; pageTo: number | null; pageCount: number;
  startedAt: Date; endedAt: Date | null;
};

export function progressSteps(source: string, totalPages: number | null, chapterCount: number, read: ReadRow[]) {
  const ordered = [...read].sort((a, b) => a.id - b.id);
  if (source !== "personal") {
    const seen = new Set<number>();
    return {
      unit: "chapters" as const, total: chapterCount,
      steps: ordered.map((row) => { seen.add(row.chapterId); return { id: row.id, reach: seen.size }; }),
    };
  }
  let reach = 0;
  const steps = ordered.map((row) => {
    // The furthest printed page reached; without page numbers, count the pages brought.
    reach = Math.max(reach, row.pageTo ?? reach + Math.max(1, row.pageCount));
    return { id: row.id, reach };
  });
  // A book cannot be shorter than the furthest page read.
  const total = totalPages ? Math.max(totalPages, reach) : null;
  return { unit: "pages" as const, total, steps };
}

/** Calendar span from the first reading begun to the last one finished, counting both ends. */
export function daysReading(read: Array<{ startedAt: Date; endedAt: Date | null }>) {
  if (!read.length) return 0;
  const first = Math.min(...read.map((s) => s.startedAt.getTime()));
  const last = Math.max(...read.map((s) => (s.endedAt ?? s.startedAt).getTime()));
  return Math.max(1, Math.ceil((last - first) / 86_400_000));
}
