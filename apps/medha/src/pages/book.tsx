import { useEffect } from "react";
import { Link, useParams } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { useGetBook, getGetBookQueryKey, useListCaptures, useGetBookRecall, getGetBookRecallQueryKey, useFinishRecall } from "@workspace/api-client-react";
import { ArrowLeft, BookOpen, Camera, Check, Clock, Mic, Sparkle } from "lucide-react";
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

  return (
    <Shell right={back}>
      <section className="rise mt-8 flex gap-6">
        <BookCover id={book.id} title={book.title} author={book.author} className="h-48 w-32 shrink-0 rounded-md shadow-[0_20px_40px_-14px_rgba(0,0,0,.8)]" />
        <div className="min-w-0 pt-1">
          <p className="text-[11px] uppercase tracking-[0.2em] text-primary">{book.category}</p>
          <h1 className="font-display mt-2 text-3xl leading-tight" data-testid="text-book-title">{book.title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{book.author}</p>
          <dl className="mt-5 flex gap-6 font-mono text-xs">
            {isPersonal ? <div><dt className="text-muted-foreground">Readings</dt><dd className="mt-0.5 text-base text-foreground" data-testid="text-capture-count">{bookCaptures.length}</dd></div> : <>
            <div><dt className="text-muted-foreground">Chapters</dt><dd className="mt-0.5 text-base text-foreground" data-testid="text-completed">{book.completedChapters}<span className="text-muted-foreground">/{book.chapterCount}</span></dd></div>
            <div><dt className="text-muted-foreground">Time read</dt><dd className="mt-0.5 text-base text-foreground" data-testid="text-total-time">{book.totalSeconds > 0 ? formatDuration(book.totalSeconds) : "—"}</dd></div></>}
          </dl>
        </div>
      </section>
      <p className="rise mt-6 text-[15px] leading-relaxed text-muted-foreground" style={{ animationDelay: "80ms" }}>{book.description}</p>

      {due && (
        <section className="rise mt-6 rounded-2xl border border-primary/50 bg-primary/5 px-5 py-5" data-testid="section-recall-due">
          <p className="text-[11px] uppercase tracking-[0.25em] text-primary">Before you move on</p>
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
              <span className="block text-[11px] uppercase tracking-[0.2em] opacity-70">Next reading</span>
              <span className="font-display text-lg">Upload more pages</span>
            </span>
            <Camera className="h-5 w-5" />
          </Link>}
          <section className="mt-12">
            <h2 className="font-display text-xl">Captured pages</h2>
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
            <span className="block text-[11px] uppercase tracking-[0.2em] opacity-70">{book.completedChapters === 0 ? "Begin" : "Continue"}</span>
            <span className="font-display text-lg">{nextChapter.title}</span>
          </span>
          <span className="font-mono text-xs opacity-80">~{readingMinutes(nextChapter.wordCount)} min</span>
        </Link>
      )}

      {!isPersonal && <section className="mt-12">
        <h2 className="font-display text-xl">Chapters</h2>
        <ol className="mt-4 divide-y divide-border border-y border-border">
          {chapters.map((c, i) => (
            <li key={c.id} className="rise" style={{ animationDelay: `${180 + Math.min(i, 12) * 35}ms` }}>
              <Link href={`/read/${c.id}`} data-testid={`link-chapter-${c.id}`}
                className="group flex items-center gap-4 py-3.5 transition hover:pl-1">
                <span className="w-7 font-mono text-xs text-muted-foreground">{String(c.number).padStart(2, "0")}</span>
                <span className="flex-1 truncate text-[15px] transition group-hover:text-primary">{c.title}</span>
                <span className="font-mono text-[11px] text-muted-foreground">{readingMinutes(c.wordCount)} min</span>
                <span className={`flex h-5 w-5 items-center justify-center rounded-full border ${c.completed ? "border-primary bg-primary text-primary-foreground" : "border-border"}`} data-testid={`status-chapter-${c.id}`}>
                  {c.completed && <Check className="h-3 w-3" strokeWidth={3} />}
                </span>
              </Link>
            </li>
          ))}
        </ol>
      </section>}

      <section className="mt-12">
        <h2 className="font-display text-xl">Reading sessions</h2>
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
                  <p className="font-mono text-[11px] text-muted-foreground">{formatSessionDate(s.startedAt)}</p>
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
                    <span className="font-mono text-[11px] text-foreground/70">{s.source === "pages" ? "Uploaded pages" : formatDuration(s.durationSeconds)}</span>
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
