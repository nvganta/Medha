import { useEffect, useState } from "react";
import { Link, useLocation, useParams } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { ConversationProvider } from "@elevenlabs/react";
import { useGetCard, getGetCardQueryKey, useFinishRecall, getGetBookRecallQueryKey } from "@workspace/api-client-react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { Shell, ErrorPanel } from "@/components/shell";
import { VoiceRoom } from "@/components/voice-room";
import { ReadingCard } from "@/components/reading-card";
import { cardImageUrl } from "@/lib/card-image";

/** Recall the previous reading aloud, then see what was said last time. */
export default function RecallPage() {
  const id = Number(useParams<{ id: string }>().id);
  const [, navigate] = useLocation();
  const qc = useQueryClient();
  const { data, isLoading, isError, refetch } = useGetCard(id, {
    query: { enabled: Number.isFinite(id), queryKey: getGetCardQueryKey(id), retry: false },
  });
  const finish = useFinishRecall();
  const [revealed, setRevealed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { document.title = data ? `Recall · ${data.chapterTitle} · Medha` : "Recall · Medha"; }, [data]);
  useEffect(() => { if (revealed) window.scrollTo({ top: 0, behavior: "smooth" }); }, [revealed]);

  const back = (
    <Link href={data ? `/books/${data.bookId}` : "/"} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition hover:text-foreground" data-testid="link-back-book">
      <ArrowLeft className="h-4 w-4" /> <span className="max-w-[9rem] truncate">{data?.bookTitle ?? "Back"}</span>
    </Link>
  );
  if (isLoading) return <Shell right={back}><div className="skeleton mx-auto mt-12 h-56 w-56" style={{ borderRadius: "9999px" }} /></Shell>;
  if (isError || !data) return <Shell right={back}><ErrorPanel message="There is nothing to recall here yet." onRetry={() => refetch()} /></Shell>;

  const moveOn = () => {
    setError(null);
    finish.mutate({ id }, {
      onSuccess: (status) => { qc.setQueryData(getGetBookRecallQueryKey(data.bookId), status); navigate(`/books/${data.bookId}`); },
      onError: () => setError("Could not save that. Try again."),
    });
  };

  return (
    <Shell right={back}>
      <header className="rise mt-10">
        <p className="text-[11px] uppercase tracking-[0.25em] text-primary">{revealed ? "Last time" : "Before you move on"}</p>
        <h1 className="font-display mt-2 text-3xl leading-tight" data-testid="text-recall-chapter">{data.chapterTitle}</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {revealed ? "Here is what you said then. Notice what came back and what did not." : "This is the picture drawn from what you said last time. What was it about?"}
        </p>
      </header>

      {!revealed ? (
        <div className="fade-in">
          {data.hasImage && (
            <img src={cardImageUrl(data.sessionId)} alt="Illustration from your last reading of this book"
              className="rise mx-auto mt-8 aspect-square w-full max-w-xs rounded-3xl border border-border object-cover shadow-2xl shadow-black/40" data-testid="img-recall-cue" />
          )}
          <ConversationProvider>
            <VoiceRoom key={id} mode="recall" sessionId={id} chapterTitle={data.chapterTitle}
              autoStart={false} onAutoStartConsumed={() => undefined} onFinished={() => setRevealed(true)} />
          </ConversationProvider>
          <div className="mt-6 text-center">
            <button onClick={() => setRevealed(true)} data-testid="button-reveal-recall"
              className="inline-flex min-h-11 items-center px-4 text-sm text-muted-foreground underline-offset-4 transition hover:text-foreground hover:underline">
              Skip talking and show me what I said
            </button>
          </div>
        </div>
      ) : (
        <div className="fade-in" data-testid="section-recall-reveal">
          <div className="mt-8"><ReadingCard card={data} /></div>
          {data.lockedIn.length > 0 && (
            <section className="mt-8">
              <h2 className="font-display text-xl">You had locked in</h2>
              <ul className="mt-4 space-y-2">
                {data.lockedIn.map((name, i) => <li key={i} className="rounded-xl border-l-2 border-primary bg-card/60 px-4 py-3 text-[15px]">{name}</li>)}
              </ul>
            </section>
          )}
          <div className="mt-10 text-center">
            <button onClick={moveOn} disabled={finish.isPending} data-testid="button-recall-continue"
              className="inline-flex min-h-12 items-center gap-2 rounded-full bg-primary px-8 font-medium text-primary-foreground transition hover:brightness-105 active:scale-95 disabled:opacity-50">
              {finish.isPending ? "Saving" : "Continue with the book"} <ArrowRight className="h-4 w-4" />
            </button>
            {error && <p className="mt-3 text-sm text-destructive">{error}</p>}
          </div>
        </div>
      )}
    </Shell>
  );
}
