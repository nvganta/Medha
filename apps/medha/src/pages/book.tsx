import { useEffect } from "react";
import { Link, useParams } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { useGetBook, getGetBookQueryKey, useListCaptures, useGetBookRecall, getGetBookRecallQueryKey, useFinishRecall, useSetBookCover, useRateBook, getListBooksQueryKey } from "@workspace/api-client-react";
import { useRef, useState } from "react";
import { ArrowLeft, BookOpen, Camera, Clock, ImagePlus, Mic, Share2, Sparkle } from "lucide-react";
import { RouteMap } from "@/components/route-map";
import { Stars } from "@/components/stars";
import { bookStops } from "@/lib/book-stops";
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

  return (
    <Shell right={back}>
      <section className="mt-8 flex gap-5">
        <div className="w-32 shrink-0">
          <BookCover id={book.id} title={book.title} author={book.author} hasCover={book.hasCover} version={coverVersion}
            className="aspect-[2/3] w-full rounded-md shadow-[0_18px_34px_-18px_rgba(23,35,29,.6)]" />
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
          <dl className="mt-5 flex flex-wrap gap-x-6 gap-y-3">
            <div><dd className="font-display text-2xl tabular-nums" data-testid="text-completed">{isPersonal ? book.readingCount : <>{book.completedChapters}<span className="text-muted-foreground">/{book.chapterCount}</span></>}</dd><dt className="text-xs text-muted-foreground">{isPersonal ? "readings" : "chapters"}</dt></div>
            <div><dd className="font-display text-2xl tabular-nums">{book.lockedCount}</dd><dt className="text-xs text-muted-foreground">locked in</dt></div>
            {book.daysReading > 0 && <div><dd className="font-display text-2xl tabular-nums" data-testid="text-days">{book.daysReading}</dd><dt className="text-xs text-muted-foreground">{book.daysReading === 1 ? "day" : "days"}</dt></div>}
            {book.totalSeconds >= 60 && <div><dd className="font-display text-2xl tabular-nums" data-testid="text-total-time">{formatDuration(book.totalSeconds)}</dd><dt className="text-xs text-muted-foreground">reading</dt></div>}
          </dl>
        </div>
      </section>
      {coverNote && <p className="mt-2 text-sm text-muted-foreground" role="status" data-testid="status-cover">{coverNote}</p>}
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
              <span className="block text-xs opacity-70">Next reading</span>
              <span className="font-display text-lg">Upload more pages</span>
            </span>
            <Camera className="h-5 w-5" />
          </Link>}
          <section className="mt-12">
            <h2 className="font-display text-2xl">Pages you brought</h2>
            {captures.isLoading && <div className="mt-4 skeleton h-16" />}
            {captures.isError && <p className="mt-4 text-sm text-destructive" data-testid="status-captures-error">Captured pages could not be loaded. <button className="underline" onClick={() => captures.refetch()} data-testid="button-retry-captures">Retry</button></p>}
            {captures.data && bookCaptures.length === 0 && (
              <div className="mt-4 rounded-2xl border border-dashed border-border px-5 py-8 text-center" data-testid="status-no-captures">
                <Camera className="mx-auto h-5 w-5 text-muted-foreground" />
                <p className="mt-3 text-sm text-muted-foreground">No pages from this book yet. Read a few, then photograph them.</p>
              </div>
            )}
            {bookCaptures.length > 0 && <CaptureList captures={bookCaptures} testid="list-book-captures" showBook={false} />}
          </section>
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
          <p className="mt-1 text-sm text-muted-foreground">{isPersonal ? "Each stop is one reading. The line runs as far as you have read and explained." : "Each stop is a chapter. The line runs as far as you have read."}</p>
          <Link href={`/books/${book.id}/card`} data-testid="button-share-route"
            className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-full bg-primary px-5 text-sm font-medium text-primary-foreground transition hover:brightness-110 active:scale-95">
            <Share2 className="h-4 w-4" /> Share your route
          </Link>
          <RouteMap seed={book.id} stops={stops} className="mt-6" />
        </section>
      )}

      <section className="mt-12">
        <h2 className="font-display text-2xl">Readings</h2>
        {sorted.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-dashed border-border px-5 py-8 text-center" data-testid="status-no-sessions">
            <Clock className="mx-auto h-5 w-5 text-muted-foreground" />
            <p className="mt-3 text-sm text-muted-foreground">No sessions yet. {isPersonal ? "Bring the pages you are about to read to get context first." : "Your first one starts the moment you open a chapter."}</p>
          </div>
        ) : (
          <ul className="mt-4 space-y-2">
            {sorted.map((s) => (
              <li key={s.id} className="flex items-center justify-between rounded-xl bg-card/60 px-4 py-3" data-testid={`row-session-${s.id}`}>
                <div className="min-w-0">
                  <p className="truncate text-sm">{s.chapterTitle}</p>
                  <p className="font-mono text-xs text-muted-foreground">{formatSessionDate(s.startedAt)}</p>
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
