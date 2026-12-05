import { useEffect } from "react";
import { Link, useParams } from "wouter";
import { useGetCard, getGetCardQueryKey } from "@workspace/api-client-react";
import { Shell, ErrorPanel } from "@/components/shell";
import { ReadingCard } from "@/components/reading-card";

/** Public, read-only view of one card. This is what a shared link opens. */
export default function CardPage() {
  const id = Number(useParams<{ id: string }>().id);
  const { data, isLoading, isError, refetch } = useGetCard(id, {
    query: { enabled: Number.isFinite(id), queryKey: getGetCardQueryKey(id), retry: false },
  });
  useEffect(() => { document.title = data ? `${data.chapterTitle} · ${data.bookTitle} · Medha` : "Card · Medha"; }, [data]);

  if (isLoading) return <Shell><div className="skeleton mx-auto mt-10 aspect-[4/5] w-full max-w-sm" /></Shell>;
  if (isError || !data) return <Shell><ErrorPanel message="This card could not be found." onRetry={() => refetch()} /></Shell>;

  return (
    <Shell>
      <header className="rise mt-8 text-center">
        <p className="text-[11px] uppercase tracking-[0.25em] text-primary">{data.bookTitle}{data.author ? ` · ${data.author}` : ""}</p>
        <h1 className="font-display mt-2 text-2xl leading-tight" data-testid="text-card-chapter">{data.chapterTitle}</h1>
        <p className="mt-2 text-sm text-muted-foreground">Read, then explained back out loud. This is what stuck.</p>
      </header>
      <div className="rise mt-8"><ReadingCard card={data} /></div>

      {data.lockedIn.length > 0 && (
        <section className="rise mt-10">
          <h2 className="font-display text-xl">Locked in</h2>
          <ul className="mt-4 space-y-2">
            {data.lockedIn.map((name, i) => (
              <li key={i} className="rounded-xl border-l-2 border-primary bg-card/60 px-4 py-3 text-[15px]">{name}</li>
            ))}
          </ul>
        </section>
      )}

      <section className="rise mt-10 rounded-2xl bg-primary px-6 py-6 text-primary-foreground">
        <p className="text-[11px] uppercase tracking-[0.25em] opacity-70">A question for you</p>
        <p className="font-display mt-2 text-xl leading-snug" data-testid="text-card-challenge">{data.challengeQuestion}</p>
      </section>

      <div className="mt-10 text-center">
        <Link href="/" className="inline-flex min-h-11 items-center rounded-full border border-primary/50 px-6 text-sm text-primary transition hover:bg-primary hover:text-primary-foreground active:scale-95" data-testid="link-card-home">
          Read something with Medha
        </Link>
      </div>
    </Shell>
  );
}
