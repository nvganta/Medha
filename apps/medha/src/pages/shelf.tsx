import { useEffect } from "react";
import { Link } from "wouter";
import { useListBooks, useListCaptures, type Book } from "@workspace/api-client-react";
import { Camera } from "lucide-react";
import { Shell, ErrorPanel } from "@/components/shell";
import { BookCover } from "@/components/book-cover";
import { RouteTrace } from "@/components/route-map";
import { CaptureList } from "@/components/capture/draft-list";
import { formatDuration } from "@/lib/format";

export default function Shelf() {
  const books = useListBooks();
  const captures = useListCaptures();
  useEffect(() => { document.title = "Your shelf · Medha"; }, []);

  const all = books.data ?? [];
  const mine = all.filter((b) => b.source === "personal" || b.readingCount > 0);
  const untouched = all.filter((b) => b.source === "example" && b.readingCount === 0);
  const totals = all.reduce((t, b) => ({ readings: t.readings + b.readingCount, locked: t.locked + b.lockedCount, seconds: t.seconds + b.totalSeconds }), { readings: 0, locked: 0, seconds: 0 });
  const drafts = (captures.data ?? []).filter((c) => c.status === "draft" || (c.status === "confirmed" && (c.readingStatus === "prepared" || c.readingStatus === "reading")))
    .sort((a, b) => +new Date(b.updatedAt) - +new Date(a.updatedAt));

  return (
    <Shell>
      <section className="pt-8">
        <h1 className="font-display text-[2.6rem] sm:text-5xl">Read it. Say it back. Keep it.</h1>
        <p className="mt-4 max-w-md font-serif text-[17px] leading-relaxed text-muted-foreground">
          Medha sets the scene before you read, listens while you explain it afterwards, and maps what stayed with you.
        </p>
        <Link href="/capture" data-testid="button-start-capture"
          className="mt-6 inline-flex min-h-14 w-full items-center justify-center gap-3 rounded-full bg-primary px-7 text-lg font-semibold text-primary-foreground transition hover:brightness-110 active:scale-[0.98] sm:w-auto">
          <Camera className="h-5 w-5" /> Start a reading
        </Link>
      </section>

      {books.data && totals.readings > 0 && (
        <dl className="mt-10 grid grid-cols-3 border-y border-foreground/15 py-4" data-testid="stats-totals">
          <Total value={String(totals.readings)} label={totals.readings === 1 ? "session" : "sessions"} />
          <Total value={String(totals.locked)} label="ideas that stuck" />
          <Total value={totals.seconds >= 60 ? formatDuration(totals.seconds) : "—"} label="time reading" />
        </dl>
      )}

      {captures.isError && <ErrorPanel message="Your readings in progress could not be loaded." onRetry={() => captures.refetch()} />}
      {drafts.length > 0 && (
        <section className="mt-10">
          <h2 className="font-display text-2xl">Pick up where you left off</h2>
          <CaptureList captures={drafts} testid="list-drafts" />
        </section>
      )}

      {books.isError && <ErrorPanel message="Your shelf could not be loaded." onRetry={() => books.refetch()} />}
      {books.isLoading && <div className="mt-10 grid grid-cols-2 gap-4 sm:grid-cols-3">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton aspect-[2/3]" />)}</div>}

      {books.data && (
        <section className="mt-12">
          <h2 className="font-display text-2xl">Your books</h2>
          {mine.length === 0 ? (
            <p className="mt-3 max-w-sm text-[15px] text-muted-foreground" data-testid="status-no-personal-books">
              Nothing here yet. Start a reading with any book you have to hand, or open one of the books below.
            </p>
          ) : (
            <ul className="mt-5 grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3">{mine.map((b) => <BookTile key={b.id} b={b} />)}</ul>
          )}
        </section>
      )}

      {untouched.length > 0 && (
        <section className="mt-14">
          <h2 className="font-display text-2xl">Books to read here</h2>
          <p className="mt-1 text-[15px] text-muted-foreground">Three classics you can read inside Medha.</p>
          <ul className="mt-5 grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3">{untouched.map((b) => <BookTile key={b.id} b={b} />)}</ul>
        </section>
      )}
    </Shell>
  );
}

function Total({ value, label }: { value: string; label: string }) {
  return (
    <div>
      <dd className="font-display text-3xl tabular-nums">{value}</dd>
      <dt className="text-xs text-muted-foreground">{label}</dt>
    </div>
  );
}

/** A book on the shelf: its cover with the route through it, filled as far as you have read. */
function BookTile({ b }: { b: Book }) {
  const { reached, total, unit } = b.progress;
  const fraction = total ? reached / total : reached > 0 ? 0.6 : 0;
  return (
    <li>
      <Link href={`/books/${b.id}`} data-testid={`card-book-${b.id}`} className="group block">
        <div className="relative aspect-[2/3] overflow-hidden rounded-md shadow-[0_14px_28px_-16px_rgba(23,35,29,.6)] transition group-hover:-translate-y-0.5 group-active:scale-[0.99]">
          <BookCover id={b.id} title={b.title} author={b.author} hasCover={b.hasCover} className="absolute inset-0 h-full w-full" />
          {reached > 0 && <>
            <div className="absolute inset-0 bg-[rgba(23,35,29,.42)]" />
            <RouteTrace seed={b.id} fraction={fraction} className="absolute inset-0 h-full w-full" />
          </>}
        </div>
        <h3 className="mt-3 truncate text-[15px] font-semibold leading-tight" data-testid={`text-title-${b.id}`}>{b.title}</h3>
        <p className="truncate text-sm text-muted-foreground">{b.author || "Author not noted"}</p>
        <p className="mt-1 text-xs text-muted-foreground" data-testid={`text-progress-${b.id}`}>
          {reached === 0 ? "Not started"
            : total ? `${Math.max(1, Math.round((reached / total) * 100))}% read, ${unit === "pages" ? `page ${reached} of ${total}` : `${reached} of ${total} chapters`}`
            : `${reached} ${reached === 1 ? "page" : "pages"} read`}
        </p>
      </Link>
    </li>
  );
}
