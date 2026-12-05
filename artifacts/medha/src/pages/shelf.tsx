import { useEffect } from "react";
import { Link } from "wouter";
import { useListBooks } from "@workspace/api-client-react";
import { ArrowUpRight } from "lucide-react";
import { Shell, ErrorPanel } from "@/components/shell";
import { BookCover } from "@/components/book-cover";
import { formatDuration } from "@/lib/format";

export default function Shelf() {
  const { data: books, isLoading, isError, refetch } = useListBooks();
  useEffect(() => { document.title = "Your shelf · Medha"; }, []);

  return (
    <Shell>
      <section className="rise pt-10 pb-10">
        <p className="text-xs uppercase tracking-[0.25em] text-primary">Strava for reading</p>
        <h1 className="font-display mt-3 text-4xl leading-[1.05] sm:text-5xl">
          Three books worth<br /><em className="font-light text-muted-foreground">understanding slowly.</em>
        </h1>
        <p className="mt-4 max-w-md text-[15px] leading-relaxed text-muted-foreground">
          Pick a chapter, read it whole, and Medha keeps honest time while you do.
        </p>
      </section>

      {isLoading && (
        <div className="space-y-5">
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex gap-5 rounded-2xl border border-border p-4">
              <div className="skeleton h-36 w-24 shrink-0" />
              <div className="flex-1 space-y-3 pt-2"><div className="skeleton h-5 w-2/3" /><div className="skeleton h-3 w-1/3" /><div className="skeleton h-3 w-full" /></div>
            </div>
          ))}
        </div>
      )}
      {isError && <ErrorPanel message="We could not reach your shelf." onRetry={() => refetch()} />}
      {books && books.length === 0 && (
        <p className="mt-10 text-center text-muted-foreground" data-testid="status-empty">The shelf is empty for now.</p>
      )}

      <ul className="space-y-5">
        {books?.map((b, i) => {
          const pct = b.chapterCount ? (b.completedChapters / b.chapterCount) * 100 : 0;
          return (
            <li key={b.id} className="rise" style={{ animationDelay: `${120 + i * 110}ms` }}>
              <Link href={`/books/${b.id}`} data-testid={`card-book-${b.id}`}
                className="group flex gap-5 rounded-2xl border border-border bg-card/50 p-4 transition duration-300 hover:-translate-y-0.5 hover:border-primary/40 hover:bg-card active:scale-[0.99]">
                <BookCover id={b.id} title={b.title} author={b.author}
                  className="h-36 w-24 shrink-0 rounded-md shadow-[0_14px_30px_-12px_rgba(0,0,0,.7)] transition duration-500 group-hover:-rotate-2" />
                <div className="flex min-w-0 flex-1 flex-col">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[11px] uppercase tracking-[0.2em] text-muted-foreground">{b.category}</p>
                      <h2 className="font-display mt-1 text-xl leading-tight" data-testid={`text-title-${b.id}`}>{b.title}</h2>
                      <p className="text-sm text-muted-foreground">{b.author}</p>
                    </div>
                    <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-primary" />
                  </div>
                  <p className="mt-2 line-clamp-2 text-[13px] leading-relaxed text-muted-foreground/90">{b.description}</p>
                  <div className="mt-auto pt-3">
                    <div className="h-[3px] overflow-hidden rounded-full bg-muted">
                      <div className="h-full origin-left rounded-full bg-primary transition-transform duration-700" style={{ transform: `scaleX(${pct / 100})` }} />
                    </div>
                    <p className="mt-1.5 font-mono text-[11px] text-muted-foreground" data-testid={`text-progress-${b.id}`}>
                      {b.completedChapters}/{b.chapterCount} chapters{b.totalSeconds > 0 ? ` · ${formatDuration(b.totalSeconds)} read` : ""}
                    </p>
                  </div>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
    </Shell>
  );
}
