import { useEffect, useState } from "react";
import { Link } from "wouter";
import { useListBooks, useListCaptures, type Book } from "@workspace/api-client-react";
import { ArrowRight, Camera } from "lucide-react";
import { Shell, ErrorPanel } from "@/components/shell";
import { BookCover } from "@/components/book-cover";
import { RouteTrace } from "@/components/route-map";

export default function Shelf() {
  const books = useListBooks();
  const captures = useListCaptures();
  const [showMore, setShowMore] = useState(false);
  useEffect(() => { document.title = "Medha"; }, []);

  const all = books.data ?? [];
  const mine = all.filter((b) => b.source === "personal" || b.readingCount > 0);
  const untouched = all.filter((b) => b.source === "example" && b.readingCount === 0);
  // One thing to pick back up, not a list: the most recent unfinished session.
  const unfinished = (captures.data ?? []).filter((c) => c.status === "draft" || (c.status === "confirmed" && (c.readingStatus === "prepared" || c.readingStatus === "reading")))
    .sort((a, b) => +new Date(b.updatedAt) - +new Date(a.updatedAt))[0];
  const examplesOpen = showMore || (books.data !== undefined && mine.length === 0);

  return (
    <Shell>
      <Link href="/capture" data-testid="button-start-capture"
        className="mt-8 inline-flex min-h-16 w-full items-center justify-center gap-3 rounded-full bg-primary px-7 text-xl font-semibold text-primary-foreground transition hover:brightness-110 active:scale-[0.98]">
        <Camera className="h-6 w-6" /> Start a session
      </Link>

      {unfinished && (
        <Link href={unfinished.status === "confirmed" && unfinished.sessionId ? `/sessions/${unfinished.sessionId}` : `/captures/${unfinished.id}`} data-testid="link-continue"
          className="mt-3 flex min-h-14 items-center justify-between gap-3 rounded-full border border-foreground/20 px-6 transition hover:border-foreground/50 active:scale-[0.98]">
          <span className="min-w-0 truncate text-[15px]"><span className="font-semibold">Continue</span> <span className="text-muted-foreground">{unfinished.bookTitle}</span></span>
          <ArrowRight className="h-5 w-5 shrink-0" />
        </Link>
      )}

      {books.isError && <ErrorPanel message="Your books could not be loaded." onRetry={() => books.refetch()} />}
      {books.isLoading && <div className="mt-10 grid grid-cols-2 gap-4 sm:grid-cols-3">{[0, 1, 2].map((i) => <div key={i} className="skeleton aspect-[2/3]" />)}</div>}

      {books.data && mine.length > 0 && (
        <section className="mt-10">
          <h1 className="font-display text-2xl">Your books</h1>
          <ul className="mt-5 grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3">{mine.map((b) => <BookTile key={b.id} b={b} />)}</ul>
        </section>
      )}

      {untouched.length > 0 && (
        <section className="mt-10">
          {examplesOpen ? (
            <>
              <h2 className="font-display text-2xl">{mine.length === 0 ? "Pick a book to start" : "Books to read here"}</h2>
              <ul className="mt-5 grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3">{untouched.map((b) => <BookTile key={b.id} b={b} />)}</ul>
            </>
          ) : (
            <button onClick={() => setShowMore(true)} data-testid="button-show-examples"
              className="min-h-11 text-[15px] text-muted-foreground underline underline-offset-4 hover:text-foreground">
              Show {untouched.length} more {untouched.length === 1 ? "book" : "books"} you can read here
            </button>
          )}
        </section>
      )}

      {/* Wide screens have this in the side navigation. */}
      <p className="mt-12 lg:hidden">
        <Link href="/progress" data-testid="link-progress" className="inline-flex min-h-11 items-center text-[15px] text-muted-foreground underline underline-offset-4 hover:text-foreground">Sessions and progress</Link>
      </p>
    </Shell>
  );
}

/** A book on the shelf: its cover with the route through it, filled as far as you have read. */
function BookTile({ b }: { b: Book }) {
  const { reached, total, unit } = b.progress;
  const fraction = total ? reached / total : reached > 0 ? 0.6 : 0;
  return (
    <li>
      <Link href={`/books/${b.id}`} data-testid={`card-book-${b.id}`} className="group block">
        <div className="relative aspect-[2/3] overflow-hidden rounded-md shadow-[0_14px_28px_-16px_rgba(22,32,43,.6)] transition group-hover:-translate-y-0.5 group-active:scale-[0.99]">
          <BookCover id={b.id} title={b.title} author={b.author} hasCover={b.hasCover} className="absolute inset-0 h-full w-full" />
          {reached > 0 && <>
            <div className="absolute inset-0 bg-[rgba(22,32,43,.42)]" />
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
