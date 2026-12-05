import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useParams } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetChapter, getGetChapterQueryKey, useStartReading, useFinishReading,
  getGetBookQueryKey, getListBooksQueryKey, useGetSession, getGetSessionQueryKey, type ReadingSession,
} from "@workspace/api-client-react";
import { ArrowLeft, Check, ChevronDown } from "lucide-react";
import { usePrimerRequest, PrimerBody } from "@/components/primer";
import { ErrorPanel } from "@/components/shell";
import { formatClock } from "@/lib/format";

export default function Reader() {
  const params = useParams<{ id: string }>();
  const chapterId = Number(params.id);
  const qc = useQueryClient();
  const [, navigate] = useLocation();
  const { data: chapter, isLoading, isError, refetch } = useGetChapter(chapterId, {
    query: { enabled: Number.isFinite(chapterId), queryKey: getGetChapterQueryKey(chapterId) },
  });
  const start = useStartReading();
  const finish = useFinishReading();
  const startRef = useRef(start.mutate); startRef.current = start.mutate;
  const finishRef = useRef(finish.mutate); finishRef.current = finish.mutate;
  const startedFor = useRef<number | null>(null);
  const finishing = useRef(false);

  const [session, setSession] = useState<ReadingSession | null>(null);
  const [startError, setStartError] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [progress, setProgress] = useState(0);

  const begin = () => {
    setStartError(false);
    startRef.current({ data: { chapterId } }, {
      onSuccess: (s) => {
        setSession(s);
        qc.invalidateQueries({ queryKey: getGetBookQueryKey(s.bookId) });
      },
      onError: () => { startedFor.current = null; setStartError(true); },
    });
  };

  useEffect(() => {
    if (!Number.isFinite(chapterId) || startedFor.current === chapterId) return;
    startedFor.current = chapterId;
    setSession(null); finishing.current = false;
    begin();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chapterId]);

  useEffect(() => {
    if (!session) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [session]);

  useEffect(() => {
    const onScroll = () => {
      const h = document.documentElement.scrollHeight - window.innerHeight;
      setProgress(h > 0 ? Math.min(1, window.scrollY / h) : 0);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [chapter]);

  useEffect(() => {
    document.title = chapter ? `${chapter.title} · ${chapter.bookTitle} · Medha` : "Reading · Medha";
  }, [chapter]);

  const paragraphs = useMemo(
    () => (chapter?.text ?? "").split(/\n\s*\n/).map((p) => p.replace(/\s*\n\s*/g, " ").trim()).filter(Boolean),
    [chapter?.text],
  );

  const elapsed = session ? (now - new Date(session.startedAt).getTime()) / 1000 : 0;

  const done = () => {
    if (!session || finishing.current) return;
    finishing.current = true;
    finishRef.current({ id: session.id }, {
      onSuccess: (s) => {
        qc.invalidateQueries({ queryKey: getListBooksQueryKey() });
        qc.invalidateQueries({ queryKey: getGetBookQueryKey(s.bookId) });
        qc.invalidateQueries({ queryKey: getGetChapterQueryKey(s.chapterId) });
        navigate(`/sessions/${s.id}?start=1`);
      },
      onError: () => { finishing.current = false; },
    });
  };

  return (
    <div className="min-h-[100dvh]">
      <header className="sticky top-0 z-40 border-b border-border/60 bg-background/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-5 py-3">
          <Link href={chapter ? `/books/${chapter.bookId}` : "/"} className="flex items-center gap-1.5 text-sm text-muted-foreground transition hover:text-foreground" data-testid="link-back-book">
            <ArrowLeft className="h-4 w-4" /> <span className="max-w-[9rem] truncate">{chapter?.bookTitle ?? "Back"}</span>
          </Link>
          <div className="flex items-center gap-2 font-mono text-sm tabular-nums" data-testid="text-timer">
            <span className={`h-1.5 w-1.5 rounded-full ${session ? "breathe bg-primary" : "bg-muted-foreground/40"}`} />
            {session ? formatClock(elapsed) : startError ? "--:--" : "starting"}
          </div>
        </div>
        <div className="h-[2px] bg-transparent">
          <div className="h-full origin-left bg-primary/80" style={{ transform: `scaleX(${progress})` }} />
        </div>
      </header>

      <main className="mx-auto max-w-[36rem] px-6 pb-40">
        {startError && (
          <div className="mt-4 flex items-center justify-between rounded-xl border border-destructive/40 px-4 py-3 text-sm" data-testid="status-start-error">
            <span className="text-muted-foreground">The timer did not start.</span>
            <button onClick={() => { startedFor.current = chapterId; begin(); }} className="text-primary" data-testid="button-retry-start">Retry</button>
          </div>
        )}
        {isLoading && (
          <div className="mt-14 space-y-4"><div className="skeleton h-3 w-24" /><div className="skeleton h-9 w-3/4" />
            {Array.from({ length: 8 }).map((_, i) => <div key={i} className="skeleton h-4" style={{ width: `${88 - (i % 3) * 9}%` }} />)}</div>
        )}
        {isError && <ErrorPanel message="This chapter could not be loaded." onRetry={() => refetch()} />}
        {chapter && (
          <article className="rise">
            <p className="mt-14 text-[11px] uppercase tracking-[0.25em] text-primary">{chapter.author} · Chapter {chapter.number}</p>
            <h1 className="font-display mt-3 text-3xl leading-tight sm:text-4xl" data-testid="text-chapter-title">{chapter.title}</h1>
            <div className="my-8 h-px w-12 bg-primary/60" />
            {session && <BeforeYouRead sessionId={session.id} />}
            <div className="prose-reader font-serif text-[1.15rem] leading-[1.8] text-foreground/90" data-testid="text-chapter-body">
              {paragraphs.map((p, i) => <p key={i}>{p}</p>)}
            </div>
            <div className="mt-16 flex flex-col items-center border-t border-border pt-10 text-center">
              <p className="font-display text-lg italic text-muted-foreground">End of chapter.</p>
              <button onClick={done} disabled={!session || finish.isPending} data-testid="button-done-reading"
                className="mt-6 inline-flex items-center gap-2 rounded-full bg-primary px-8 py-3.5 font-medium text-primary-foreground transition hover:brightness-105 active:scale-95 disabled:opacity-50">
                <Check className="h-4 w-4" /> {finish.isPending ? "Saving" : "Done reading"}
              </button>
              {finish.isError && <p className="mt-3 text-sm text-destructive" data-testid="status-finish-error">Could not save. Tap again to retry.</p>}
            </div>
          </article>
        )}
      </main>

      {chapter && session && progress < 0.92 && (
        <button onClick={done} disabled={finish.isPending} data-testid="button-done-floating"
          className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 rounded-full border border-primary/40 bg-card/90 px-4 py-2.5 text-sm text-primary shadow-lg backdrop-blur transition hover:bg-primary hover:text-primary-foreground active:scale-95">
          <Check className="h-4 w-4" /> Done reading
        </button>
      )}
    </div>
  );
}

/** Context for the chapter, shown before the text. Open by default; folds away once read. */
function BeforeYouRead({ sessionId }: { sessionId: number }) {
  const { data } = useGetSession(sessionId, {
    query: { queryKey: getGetSessionQueryKey(sessionId), refetchOnWindowFocus: false,
      refetchInterval: (q) => (q.state.data?.primerStatus === "processing" ? 2000 : false) },
  });
  const primer = usePrimerRequest(data, sessionId);
  const [open, setOpen] = useState(true);
  if (!data) return null;
  return (
    <section className="mb-10 rounded-2xl border border-border bg-card/50" data-testid="section-before-you-read">
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open} data-testid="button-toggle-context"
        className="flex min-h-12 w-full items-center justify-between px-5 py-3 text-left">
        <span><span className="block text-[11px] uppercase tracking-[0.25em] text-primary">Before you read</span>
          <span className="font-display text-lg">What helps this chapter land</span></span>
        <ChevronDown className={`h-4 w-4 text-muted-foreground transition-transform duration-300 ${open ? "rotate-180" : ""}`} />
      </button>
      {open && <div className="fade-in px-5 pb-6 pt-2"><PrimerBody data={data} onRetry={primer.retry} pending={primer.pending} requestError={primer.error} lead /></div>}
    </section>
  );
}
