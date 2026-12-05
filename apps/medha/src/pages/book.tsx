import { useEffect } from "react";
import { Link, useParams } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { useGetBook, getGetBookQueryKey, useListCaptures, useGetBookRecall, getGetBookRecallQueryKey, useFinishRecall, useSetBookCover, useRateBook, useSetBookPages, getListBooksQueryKey } from "@workspace/api-client-react";
import { useRef, useState } from "react";
import { ArrowLeft, BookOpen, Camera, Clock, ImagePlus, Mic, Share2, Sparkle } from "lucide-react";
import { RouteMap } from "@/components/route-map";
import { Stars } from "@/components/stars";
import { bookStops, sessionName, pageRange } from "@/lib/book-stops";
import { ACCEPT_ATTR, PhotoError, preparePhoto } from "@/lib/photos";
import { CaptureList } from "@/components/capture/draft-list";
import { Shell, ErrorPanel } from "@/components/shell";
import { BookCover } from "@/components/book-cover";
import { formatDuration, formatSessionDate, readingMinutes } from "@/lib/format";

export default function BookPage() {
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  const { data, isLoading, isError, refetch } = useGetBook(id, {
    query: { enabled: Number.isFinite(id), queryKey: getGetBookQueryKey(id) },
  });
  const captures = useListCaptures();
  const qc = useQueryClient();
  const recall = useGetBookRecall(id, { query: { enabled: Number.isFinite(id), queryKey: getGetBookRecallQueryKey(id) } });
  const skipRecall = useFinishRecall();
  const setCover = useSetBookCover();
  const rate = useRateBook();
  const setPages = useSetBookPages();
  const [editingPages, setEditingPages] = useState(false);
  const [pagesDraft, setPagesDraft] = useState("");
  const savePages = () => {
    const n = Number(pagesDraft);
    if (pagesDraft.trim() !== "" && (!Number.isInteger(n) || n < 1 || n > 20000)) return;
    setPages.mutate({ id, data: { totalPages: pagesDraft.trim() === "" ? null : n } }, {
      onSuccess: () => { setEditingPages(false); qc.invalidateQueries({ queryKey: getGetBookQueryKey(id) }); qc.invalidateQueries({ queryKey: getListBooksQueryKey() }); },
    });
  };
  const [rateError, setRateError] = useState(false);
  const setRating = (rating: number | null) => {
    setRateError(false);
    rate.mutate({ id, data: { rating } }, {
      onSuccess: () => { qc.invalidateQueries({ queryKey: getGetBookQueryKey(id) }); qc.invalidateQueries({ queryKey: getListBooksQueryKey() }); },
      onError: () => setRateError(true),
    });
  };
  const coverInput = useRef<HTMLInputElement>(null);
  const [coverNote, setCoverNote] = useState<string | null>(null);
  const [coverVersion, setCoverVersion] = useState(0);
  const pickCover = async (file: File | undefined) => {
    if (!file) return;
    setCoverNote("Adding your cover...");
    try {
      const photo = await preparePhoto(file);
      await setCover.mutateAsync({ id, data: { dataUrl: photo.dataUrl } });
      setCoverVersion(Date.now()); setCoverNote(null);
      qc.invalidateQueries({ queryKey: getGetBookQueryKey(id) });
      qc.invalidateQueries({ queryKey: getListBooksQueryKey() });
    } catch (e) {
      setCoverNote(e instanceof PhotoError ? e.message : "That cover could not be saved. Try another photo.");
    }
  };
  useEffect(() => { document.title = data ? `${data.book.title} · Medha` : "Book · Medha"; }, [data]);

  const back = (
    <Link href="/" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition hover:text-foreground" data-testid="link-back-shelf">
      <ArrowLeft className="h-4 w-4" /> Shelf
    </Link>
  );

  if (isLoading) return (
    <Shell right={back}>
      <div className="mt-10 flex gap-6"><div className="skeleton h-48 w-32" /><div className="flex-1 space-y-3 pt-4"><div className="skeleton h-7 w-3/4" /><div className="skeleton h-4 w-1/3" /></div></div>
      <div className="mt-10 space-y-3">{[0, 1, 2, 3, 4].map((i) => <div key={i} className="skeleton h-14" />)}</div>
    </Shell>
  );
  if (isError || !data) return <Shell right={back}><ErrorPanel message="This book could not be opened." onRetry={() => refetch()} /></Shell>;

  const { book, chapters, sessions } = data;
  const due = recall.data?.due ? recall.data.card : null;
  const nextChapter = chapters.find((c) => !c.completed) ?? chapters[0];
  const isPersonal = book.source === "personal";
  const bookCaptures = (captures.data ?? []).filter((c) => c.bookId === book.id)
    .sort((a, b) => +new Date(b.updatedAt) - +new Date(a.updatedAt));
  const sorted = [...sessions].sort((a, b) => +new Date(b.startedAt) - +new Date(a.startedAt));
  const stops = bookStops(data);
  const progress = book.progress;
  const drafts = bookCaptures.filter((c) => c.status === "draft");

  return (
    <Shell right={back}>
      <section className="mt-8 flex gap-5">
        <div className="w-32 shrink-0">
          <BookCover id={book.id} title={book.title} author={book.author} hasCover={book.hasCover} version={coverVersion}
            className="aspect-[2/3] w-full rounded-md shadow-[0_18px_34px_-18px_rgba(22,32,43,.6)]" />
          <button onClick={() => coverInput.current?.click()} disabled={setCover.isPending} data-testid="button-set-cover"
            className="mt-2 inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-full text-xs text-muted-foreground underline-offset-4 transition hover:text-foreground hover:underline">
            <ImagePlus className="h-3.5 w-3.5" /> {book.hasCover ? "Change cover" : "Add your cover"}
          </button>
          <input ref={coverInput} type="file" accept={ACCEPT_ATTR} className="hidden" data-testid="input-cover"
            onChange={(e) => { void pickCover(e.target.files?.[0]); e.target.value = ""; }} />
        </div>
        <div className="min-w-0 pt-1">
          <h1 className="font-display text-3xl" data-testid="text-book-title">{book.title}</h1>
          <p className="mt-1.5 text-[15px] text-muted-foreground">{book.author || "Author not noted"}</p>
          <div className="mt-2">
            <Stars value={rate.isPending ? rate.variables?.data.rating ?? null : book.rating} onRate={setRating} busy={rate.isPending} />
            <p className="text-xs text-muted-foreground" role="status" data-testid="status-rating">
              {rateError ? "Your rating could not be saved. Tap a star to try again." : book.rating ? "Your rating, shown on your shared card" : "Tap to rate this book"}
            </p>
          </div>
          <dl className="mt-4 flex flex-wrap gap-x-6 gap-y-3">
            <div><dd className="font-display text-2xl tabular-nums" data-testid="text-completed">{book.readingCount}</dd><dt className="text-xs text-muted-foreground">{book.readingCount === 1 ? "session" : "sessions"}</dt></div>
            {book.daysReading > 0 && <div><dd className="font-display text-2xl tabular-nums" data-testid="text-days">{book.daysReading}</dd><dt className="text-xs text-muted-foreground">{book.daysReading === 1 ? "day" : "days"}</dt></div>}
            <div><dd className="font-display text-2xl tabular-nums">{book.lockedCount}</dd><dt className="text-xs text-muted-foreground">ideas stuck</dt></div>
          </dl>
        </div>
      </section>
      {coverNote && <p className="mt-2 text-sm text-muted-foreground" role="status" data-testid="status-cover">{coverNote}</p>}

      <section className="mt-6" data-testid="section-progress">
        <div className="flex items-baseline justify-between gap-3">
          <p className="font-display text-xl tabular-nums">
            {progress.total
              ? <>{Math.round((progress.reached / progress.total) * 100)}% <span className="text-base font-medium text-muted-foreground">{progress.unit === "pages" ? `page ${progress.reached} of ${progress.total}` : `${progress.reached} of ${progress.total} chapters`}</span></>
              : <>{progress.reached} <span className="text-base font-medium text-muted-foreground">{progress.reached === 1 ? "page" : "pages"} read</span></>}
          </p>
          {isPersonal && !editingPages && (
            <button onClick={() => { setPagesDraft(book.totalPages ? String(book.totalPages) : ""); setEditingPages(true); }} data-testid="button-edit-pages"
              className="min-h-11 shrink-0 text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground">
              {book.totalPages ? "Change book length" : "Set book length"}
            </button>
          )}
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label="Progress through the book"
          aria-valuemin={0} aria-valuemax={progress.total ?? undefined} aria-valuenow={progress.total ? progress.reached : undefined}>
          <div className="h-full rounded-full bg-[var(--route)]" style={{ width: `${progress.total ? Math.min(100, (progress.reached / progress.total) * 100) : progress.reached > 0 ? 100 : 0}%`, opacity: progress.total ? 1 : 0.35 }} />
        </div>
        {isPersonal && !progress.total && !editingPages && (
          <p className="mt-2 text-sm text-muted-foreground">Tell Medha how many pages your copy has and this becomes a percentage.</p>
        )}
        {editingPages && (
          <form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); savePages(); }}>
            <label className="block">
              <span className="text-xs text-muted-foreground">Pages in your copy</span>
              <input autoFocus inputMode="numeric" value={pagesDraft} onChange={(e) => setPagesDraft(e.target.value.replace(/\D/g, "").slice(0, 5))} data-testid="input-total-pages"
                className="mt-1 block w-32 rounded-lg border border-input bg-card px-3 py-2.5 tabular-nums outline-none focus:border-primary" />
            </label>
            <button type="submit" disabled={setPages.isPending} data-testid="button-save-pages" className="min-h-11 rounded-full bg-primary px-5 text-sm font-medium text-primary-foreground disabled:opacity-50">{setPages.isPending ? "Saving" : "Save"}</button>
            <button type="button" onClick={() => setEditingPages(false)} className="min-h-11 px-3 text-sm text-muted-foreground">Cancel</button>
            {setPages.isError && <p className="w-full text-sm text-destructive">That could not be saved. Try again.</p>}
          </form>
        )}
      </section>
      {!isPersonal && <p className="mt-6 font-serif text-[16px] leading-relaxed text-muted-foreground">{book.description}</p>}

      {due && (
        <section className="rise mt-6 rounded-2xl border border-primary/50 bg-primary/5 px-5 py-5" data-testid="section-recall-due">
          <p className="text-xs text-primary">Before you move on</p>
          <p className="font-display mt-2 text-xl leading-snug">What do you remember from {due.chapterTitle}?</p>
          <p className="mt-1 text-sm text-muted-foreground">A minute of recall now is what makes last time stick.</p>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Link href={`/recall/${due.sessionId}`} data-testid="button-start-recall"
              className="inline-flex min-h-11 items-center gap-2 rounded-full bg-primary px-6 text-sm font-medium text-primary-foreground transition hover:brightness-105 active:scale-95">
              <Mic className="h-4 w-4" /> Recall it
            </Link>
            <button disabled={skipRecall.isPending} data-testid="button-skip-recall"
              onClick={() => skipRecall.mutate({ id: due.sessionId }, { onSuccess: (d) => qc.setQueryData(getGetBookRecallQueryKey(id), d) })}
              className="inline-flex min-h-11 items-center rounded-full px-4 text-sm text-muted-foreground transition hover:text-foreground disabled:opacity-50">
              Skip this time
            </button>
          </div>
        </section>
      )}

      {isPersonal && (
        <>
          {!due && <Link href={`/capture?book=${book.id}`} data-testid="button-upload-more"
            className="rise mt-6 flex items-center justify-between rounded-2xl bg-primary px-5 py-4 text-primary-foreground transition hover:brightness-105 active:scale-[0.98]" style={{ animationDelay: "140ms" }}>
            <span>
              <span className="block text-xs opacity-70">Bring the pages you are about to read</span>
              <span className="font-display text-lg">{book.readingCount > 0 ? `Start session ${sessions.length + 1}` : "Start your first session"}</span>
            </span>
            <Camera className="h-5 w-5" />
          </Link>}
          {drafts.length > 0 && (
            <section className="mt-10">
              <h2 className="font-display text-2xl">Not finished adding</h2>
              <CaptureList captures={drafts} testid="list-book-captures" showBook={false} />
            </section>
          )}
        </>
      )}

      {!isPersonal && nextChapter && !due && (
        <Link href={`/read/${nextChapter.id}`} data-testid="button-continue"
          className="rise mt-6 flex items-center justify-between rounded-2xl bg-primary px-5 py-4 text-primary-foreground transition hover:brightness-105 active:scale-[0.98]" style={{ animationDelay: "140ms" }}>
          <span>
            <span className="block text-xs opacity-70">{book.completedChapters === 0 ? "Begin" : "Continue"}</span>
            <span className="font-display text-lg">{nextChapter.title}</span>
          </span>
          <span className="font-mono text-xs opacity-80">~{readingMinutes(nextChapter.wordCount)} min</span>
        </Link>
      )}

      {stops.length > 0 && (
        <section className="mt-12">
          <h2 className="font-display text-2xl">Your route through it</h2>
          <p className="mt-1 text-sm text-muted-foreground">{isPersonal ? "Each stop is one session, in order." : "Each stop is a chapter. The line runs as far as you have read."}</p>
          <Link href={`/books/${book.id}/card`} data-testid="button-share-route"
            className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-full bg-primary px-5 text-sm font-medium text-primary-foreground transition hover:brightness-110 active:scale-95">
            <Share2 className="h-4 w-4" /> Share your route
          </Link>
          <RouteMap seed={book.id} stops={stops} className="mt-6" />
        </section>
      )}

      <section className="mt-12">
        <h2 className="font-display text-2xl">Sessions</h2>
        {sorted.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-dashed border-border px-5 py-8 text-center" data-testid="status-no-sessions">
            <Clock className="mx-auto h-5 w-5 text-muted-foreground" />
            <p className="mt-3 text-sm text-muted-foreground">No sessions yet. {isPersonal ? "Photograph the pages you are about to read and Medha sets the scene first." : "Your first one starts when you open a chapter."}</p>
          </div>
        ) : (
          <ul className="mt-4 space-y-2">
            {sorted.map((s) => (
              <li key={s.id} className="flex items-center justify-between rounded-xl bg-card/60 px-4 py-3" data-testid={`row-session-${s.id}`}>
                <div className="min-w-0">
                  <p className="truncate text-[15px] font-semibold">{isPersonal ? sessionName(s) : s.chapterTitle}</p>
                  <p className="text-xs text-muted-foreground">{[isPersonal ? pageRange(s) : null, formatSessionDate(s.startedAt)].filter(Boolean).join(", ")}</p>
                </div>
                {s.source === "pages" && s.status !== "read" ? (
                  <Link href={`/sessions/${s.id}`} className="flex items-center gap-2 text-xs text-primary" data-testid={`link-session-${s.id}`}>
                    {s.status === "reading"
                      ? <><span className="breathe h-1.5 w-1.5 rounded-full bg-primary" /> Continue reading</>
                      : <><BookOpen className="h-3 w-3" /> Get context</>}
                  </Link>
                ) : s.status === "reading" ? (
                  <Link href={`/read/${s.chapterId}`} className="flex items-center gap-2 text-xs text-primary" data-testid={`link-resume-${s.id}`}>
                    <span className="breathe h-1.5 w-1.5 rounded-full bg-primary" /> In progress
                  </Link>
                ) : (
                  <Link href={`/sessions/${s.id}`} data-testid={`link-session-${s.id}`}
                    className="group flex shrink-0 flex-col items-end gap-0.5 pl-3">
                    <span className="flex items-center gap-1.5 text-xs text-primary transition group-hover:translate-x-[-2px]">
                      {s.explanationStatus === "complete"
                        ? <><Sparkle className="h-3 w-3" /> Results</>
                        : <><Mic className="h-3 w-3" /> {s.explanationStatus === "idle" ? (s.source === "pages" ? "Explain what you read" : "Explain") : s.explanationStatus === "failed" ? "Resume" : "Saved talk"}</>}
                    </span>
                    <span className="font-mono text-xs text-foreground/70">{s.source === "pages" ? "Uploaded pages" : formatDuration(s.durationSeconds)}</span>
                  </Link>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </Shell>
  );
}
