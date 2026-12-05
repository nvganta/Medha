import { useEffect } from "react";
import { Link, useParams } from "wouter";
import { useGetBook, getGetBookQueryKey } from "@workspace/api-client-react";
import { Shell, ErrorPanel } from "@/components/shell";
import { BookCard } from "@/components/reading-card";
import { Stars } from "@/components/stars";
import { bookCardData, bookStops } from "@/lib/book-stops";

/** Public, read-only view of a reader's route through one book. This is what a shared book link opens. */
export default function BookCardPage() {
  const id = Number(useParams<{ id: string }>().id);
  const { data, isLoading, isError, refetch } = useGetBook(id, {
    query: { enabled: Number.isFinite(id), queryKey: getGetBookQueryKey(id), retry: false },
  });
  useEffect(() => { document.title = data ? `${data.book.title} · Medha` : "Book · Medha"; }, [data]);

  if (isLoading) return <Shell plain><div className="skeleton mx-auto mt-10 aspect-[4/5] w-full max-w-sm" /></Shell>;
  if (isError || !data) return <Shell plain><ErrorPanel message="This book could not be found." onRetry={() => refetch()} /></Shell>;

  const { book } = data;
  const card = bookCardData(data);
  const done = bookStops(data).filter((stop) => stop.done);
  return (
    <Shell plain>
      <header className="mt-8 text-center">
        <h1 className="font-display text-3xl" data-testid="text-book-card-title">{book.title}</h1>
        {book.author && <p className="mt-1.5 text-[15px] text-muted-foreground">{book.author}</p>}
        <div className="mt-3 flex flex-col items-center gap-1">
          <Stars value={book.rating} />
          <p className="text-sm text-muted-foreground" data-testid="text-book-card-rating">{book.rating ? `Rated ${book.rating} out of 5 by its reader` : "Not rated yet"}</p>
        </div>
      </header>
      <div className="mt-8"><BookCard book={card} /></div>

      {done.length > 0 && (
        <section className="mt-10">
          <h2 className="font-display text-2xl">Read so far</h2>
          <ol className="mt-4 space-y-2">
            {done.map((stop, i) => (
              <li key={i} className="flex items-baseline gap-3 border-b border-foreground/10 pb-2 text-[15px]">
                <span className="w-6 shrink-0 text-right text-sm tabular-nums text-muted-foreground">{i + 1}</span>{stop.label}
              </li>
            ))}
          </ol>
        </section>
      )}

      <div className="mt-10 text-center">
        <Link href="/" className="inline-flex min-h-11 items-center rounded-full border border-primary/50 px-6 text-sm text-primary transition hover:bg-primary hover:text-primary-foreground active:scale-95" data-testid="link-card-home">
          Read something with Medha
        </Link>
      </div>
    </Shell>
  );
}
