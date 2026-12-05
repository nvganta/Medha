import { useEffect } from "react";
import { Link } from "wouter";
import { useListBooks, useListCaptures, type Book } from "@workspace/api-client-react";
import { ArrowUpRight, Camera } from "lucide-react";
import { Shell, ErrorPanel } from "@/components/shell";
import { BookCover } from "@/components/book-cover";
import { CaptureList } from "@/components/capture/draft-list";
import { formatDuration } from "@/lib/format";

export default function Shelf() {
  const books = useListBooks();
  const captures = useListCaptures();
  useEffect(() => { document.title = "Your shelf · Medha"; }, []);

  const personal = books.data?.filter((b) => b.source === "personal") ?? [];
  const examples = books.data?.filter((b) => b.source === "example") ?? [];
  const drafts = (captures.data ?? []).filter((c) => c.status === "draft" || (c.status === "confirmed" && (c.readingStatus === "prepared" || c.readingStatus === "reading")))
    .sort((a, b) => +new Date(b.updatedAt) - +new Date(a.updatedAt));

  return (
    <Shell>
      <section className="rise pt-10 pb-8">
        <p className="text-xs uppercase tracking-[0.25em] text-primary">An honest record of understanding</p>
        <h1 className="font-display mt-3 text-4xl leading-[1.05] sm:text-5xl">
          Read any page.<br /><em className="font-light text-muted-foreground">Then say what it meant.</em>
        </h1>
        <p className="mt-4 max-w-md text-[15px] leading-relaxed text-muted-foreground">
          Photograph the pages you are about to read in your own book. Medha gives you background to read and listen to first. Then read the pages in the book itself, come back, and explain them aloud. Medha keeps what you truly understood.
        </p>
        <Link href="/capture" data-testid="button-start-capture"
          className="mt-7 flex items-center justify-between rounded-2xl bg-primary px-5 py-4 text-primary-foreground transition hover:brightness-105 active:scale-[0.98]">
          <span>
            <span className="block text-[11px] uppercase tracking-[0.2em] opacity-70">New reading</span>
            <span className="font-display text-xl">Bring pages from a book</span>
          </span>
          <Camera className="h-6 w-6" />
        </Link>
      </section>

      {captures.isError && <ErrorPanel message="Your readings in progress could not be loaded." onRetry={() => captures.refetch()} />}
      {captures.isLoading && <div className="space-y-2"><div className="skeleton h-16" /><div className="skeleton h-16" /></div>}
      {drafts.length > 0 && (
        <section className="mt-4 rise" style={{ animationDelay: "120ms" }}>
          <h2 className="font-display text-xl">In progress</h2>
          <p className="mt-1 text-sm text-muted-foreground">Drafts, context waiting to be read, and pages you are reading now. Pick up where you left off.</p>
          <CaptureList captures={drafts} testid="list-drafts" />
        </section>
      )}

      {books.isError && <ErrorPanel message="We could not reach your shelf." onRetry={() => books.refetch()} />}
      {books.isLoading && (
        <div className="mt-10 space-y-4">{[0, 1].map((i) => <div key={i} className="skeleton h-28" />)}</div>
      )}

      {books.data && (
        <section className="mt-12">
          <h2 className="font-display text-xl">Your books</h2>
          {personal.length === 0 ? (
            <div className="mt-4 rounded-2xl border border-dashed border-border px-5 py-8 text-center" data-testid="status-no-personal-books">
              <p className="font-display text-lg">Nothing on your shelf yet.</p>
              <p className="mx-auto mt-1 max-w-xs text-sm text-muted-foreground">Any book counts: a paperback, a textbook, a borrowed copy. Add it when you bring your first pages.</p>
            </div>
          ) : (
            <ul className="mt-4 space-y-3">{personal.map((b, i) => <BookRow key={b.id} b={b} i={i} />)}</ul>
          )}
        </section>
      )}

      {examples.length > 0 && (
        <section className="mt-14">
          <h2 className="font-display text-lg text-muted-foreground">Or try an example</h2>
          <p className="mt-1 text-sm text-muted-foreground">Three public-domain books you can read inside Medha, if you have none to hand.</p>
          <ul className="mt-4 space-y-3">{examples.map((b, i) => <BookRow key={b.id} b={b} i={i} compact />)}</ul>
        </section>
      )}
    </Shell>
  );
}

function BookRow({ b, i, compact }: { b: Book; i: number; compact?: boolean }) {
  const pct = b.chapterCount ? (b.completedChapters / b.chapterCount) * 100 : 0;
  return (
    <li className="rise" style={{ animationDelay: `${120 + i * 90}ms` }}>
      <Link href={`/books/${b.id}`} data-testid={`card-book-${b.id}`}
        className={`group flex gap-4 rounded-2xl border border-border p-3.5 transition duration-300 hover:-translate-y-0.5 hover:border-primary/40 hover:bg-card active:scale-[0.99] ${compact ? "bg-card/25" : "bg-card/50"}`}>
        <BookCover id={b.id} title={b.title} author={b.author}
          className={`${compact ? "h-24 w-16" : "h-28 w-20"} shrink-0 rounded-md shadow-[0_14px_30px_-12px_rgba(0,0,0,.7)] transition duration-500 group-hover:-rotate-2`} />
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              {b.source === "example" && <p className="text-[11px] uppercase tracking-[0.2em] text-muted-foreground">Example · {b.category}</p>}
              <h3 className="font-display mt-0.5 truncate text-lg leading-tight" data-testid={`text-title-${b.id}`}>{b.title}</h3>
              <p className="truncate text-sm text-muted-foreground">{b.author || "Author not noted"}</p>
            </div>
            <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground transition group-hover:text-primary" />
          </div>
          {b.source === "example" ? (
            <div className="mt-auto pt-2">
              <div className="h-[3px] overflow-hidden rounded-full bg-muted">
                <div className="h-full origin-left rounded-full bg-primary/70" style={{ transform: `scaleX(${pct / 100})` }} />
              </div>
              <p className="mt-1 font-mono text-[11px] text-muted-foreground" data-testid={`text-progress-${b.id}`}>
                {b.completedChapters}/{b.chapterCount} chapters{b.totalSeconds > 0 ? ` · ${formatDuration(b.totalSeconds)} read` : ""}
              </p>
            </div>
          ) : (
            <p className="mt-auto pt-2 font-mono text-[11px] text-muted-foreground" data-testid={`text-progress-${b.id}`}>Uploaded pages</p>
          )}
        </div>
      </Link>
    </li>
  );
}
