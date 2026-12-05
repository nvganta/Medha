import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useParams, useSearch } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { ConversationProvider } from "@elevenlabs/react";
import {
  useGetSession, getGetSessionQueryKey, useAttachConversation, useAnalyzeSession, useGetCard, getGetCardQueryKey,
  getGetBookQueryKey, getListBooksQueryKey, getListCapturesQueryKey, useBeginUploadedReading, useFinishReading, type SessionDetail, type SessionAnalysis, type TranscriptTurn,
} from "@workspace/api-client-react";
import { ArrowLeft, BookOpen, Check, ChevronDown, RotateCcw } from "lucide-react";
import { ReadingCard } from "@/components/reading-card";
import { Sketch } from "@/components/sketch";
import { ACTIVITY_KEY } from "@/components/activity";
import { usePrimerRequest, PrimerBody, PrimerDrawer } from "@/components/primer";
import { Shell, ErrorPanel } from "@/components/shell";
import { VoiceRoom, readPending, writePending, clearPending, type Pending } from "@/components/voice-room";
import { formatDuration, formatSessionDate } from "@/lib/format";
import { sessionName, pageRange } from "@/lib/book-stops";

const POLL_MS = 4000;
const POLL_LIMIT_MS = 120000;
const slug = (s: string) => "concept-" + s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

type Work = { kind: "none" } | { kind: "saving" } | { kind: "processing" } | { kind: "error"; message: string; retry: "attach" | "analyze" };

export default function SessionPage() {
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  const search = useSearch();
  const [, navigate] = useLocation();
  const qc = useQueryClient();
  const { data, isLoading, isError, refetch } = useGetSession(id, {
    query: { enabled: Number.isFinite(id), queryKey: getGetSessionQueryKey(id), refetchOnWindowFocus: false,
      refetchInterval: (q) => (q.state.data?.primerStatus === "processing" ? 2000 : q.state.data?.cardStatus === "processing" ? 4000 : false) },
  });
  const attach = useAttachConversation();
  const analyze = useAnalyzeSession();
  const attachRef = useRef(attach.mutateAsync); attachRef.current = attach.mutateAsync;
  const analyzeRef = useRef(analyze.mutateAsync); analyzeRef.current = analyze.mutateAsync;

  const primerReq = usePrimerRequest(data, id);
  const begin = useBeginUploadedReading();
  const finish = useFinishReading();
  const [stageError, setStageError] = useState<string | null>(null);
  const touchLists = (bookId: number) => {
    qc.invalidateQueries({ queryKey: getGetBookQueryKey(bookId) });
    qc.invalidateQueries({ queryKey: getListBooksQueryKey() });
    qc.invalidateQueries({ queryKey: getListCapturesQueryKey() });
  };
  const beginReading = () => {
    setStageError(null);
    begin.mutate({ id }, {
      onSuccess: (d) => { qc.setQueryData(getGetSessionQueryKey(id), d); touchLists(d.session.bookId); window.scrollTo({ top: 0, behavior: "smooth" }); },
      onError: () => setStageError("Could not mark this as started. Try again."),
    });
  };
  const finishReading = () => {
    setStageError(null);
    finish.mutate({ id }, {
      onSuccess: (sess) => {
        qc.setQueryData<SessionDetail>(getGetSessionQueryKey(id), (old) => old ? { ...old, session: sess } : old);
        qc.invalidateQueries({ queryKey: getGetSessionQueryKey(id) });
        touchLists(sess.bookId);
        window.scrollTo({ top: 0, behavior: "smooth" });
      },
      onError: () => setStageError("Could not save that you finished. Try again."),
    });
  };
  const [work, setWork] = useState<Work>({ kind: "none" });
  const [autoStart, setAutoStart] = useState(() => new URLSearchParams(search).get("start") === "1");
  const busy = useRef(false);
  const pollTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; if (pollTimer.current) clearTimeout(pollTimer.current); }; }, []);

  useEffect(() => { document.title = data ? `${data.session.chapterTitle} · Explain · Medha` : "Session · Medha"; }, [data]);

  const store = useCallback((d: SessionDetail) => {
    qc.setQueryData(getGetSessionQueryKey(id), d);
    qc.invalidateQueries({ queryKey: getGetBookQueryKey(d.session.bookId) });
    qc.invalidateQueries({ queryKey: getListBooksQueryKey() });
    qc.invalidateQueries({ queryKey: ACTIVITY_KEY });
    qc.invalidateQueries({ queryKey: getGetCardQueryKey(id) });
  }, [qc, id]);

  const runAnalyze = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setWork({ kind: "processing" });
    const began = Date.now();
    const tick = async () => {
      try {
        const d = await analyzeRef.current({ id });
        if (!alive.current) return;
        store(d);
        if (d.analysis) { busy.current = false; setWork({ kind: "none" }); return; }
        if (d.session.explanationStatus === "processing" && Date.now() - began < POLL_LIMIT_MS) {
          pollTimer.current = setTimeout(() => void tick(), POLL_MS);
          return;
        }
        busy.current = false;
        setWork({ kind: "error", retry: "analyze", message: d.session.explanationStatus === "processing"
          ? "Still finishing on the other end. Give it a moment, then check again."
          : d.explanationError ?? "The reflection could not be prepared." });
      } catch {
        if (!alive.current) return;
        busy.current = false;
        setWork({ kind: "error", retry: "analyze", message: "Could not reach the server. Your conversation is saved." });
      }
    };
    await tick();
  }, [id, store]);

  const finalize = useCallback(async (p: Pending) => {
    if (busy.current) return;
    busy.current = true;
    writePending(id, p);
    setWork({ kind: "saving" });
    try {
      const d = await attachRef.current({ id, data: p });
      clearPending(id);
      if (!alive.current) return;
      store(d);
      busy.current = false;
      if (d.analysis) { setWork({ kind: "none" }); return; }
      await runAnalyze();
    } catch {
      busy.current = false;
      if (alive.current) setWork({ kind: "error", retry: "attach", message: "Your conversation ended but could not be saved yet." });
    }
  }, [id, store, runAnalyze]);

  // One-time recovery on load. Never restarts a conversation.
  const recoveredFor = useRef<number | null>(null);
  useEffect(() => {
    if (!data || recoveredFor.current === id) return;
    recoveredFor.current = id;
    if (data.analysis) { clearPending(id); return; }
    const pending = readPending(id);
    if (pending && !data.conversationId) { void finalize(pending); return; }
    if (pending && data.conversationId) clearPending(id);
    if (data.conversationId && data.session.explanationStatus === "processing") void runAnalyze();
  }, [data, id, finalize, runAnalyze]);

  const back = (
    <Link href={data ? `/books/${data.session.bookId}` : "/"} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition hover:text-foreground" data-testid="link-back-book">
      <ArrowLeft className="h-4 w-4" /> <span className="max-w-[9rem] truncate">{data?.bookTitle ?? "Back"}</span>
    </Link>
  );

  if (isLoading) return (
    <Shell right={back}>
      <div className="mt-12 space-y-3"><div className="skeleton h-3 w-28" /><div className="skeleton h-8 w-3/4" /><div className="skeleton h-4 w-1/3" /></div>
      <div className="skeleton mx-auto mt-14 h-56 w-56 rounded-full" style={{ borderRadius: "9999px" }} />
    </Shell>
  );
  if (isError || !data) return <Shell right={back}><ErrorPanel message="This session could not be loaded." onRetry={() => refetch()} /></Shell>;

  const { session, analysis } = data;
  const hasCid = !!data.conversationId;

  const isPages = session.source === "pages";
  const primerProps = { onRetry: primerReq.retry, pending: primerReq.pending, requestError: primerReq.error };
  const stageErr = stageError && <p className="mt-3 text-center text-sm text-destructive" data-testid="status-stage-error">{stageError}</p>;

  let body;
  let stageKey = "";
  if (isPages && session.status === "prepared") {
    stageKey = "prepared";
    body = (
      <div className="mt-10" data-testid="section-prepared">
        <p className="rise mb-6 text-sm text-muted-foreground">Before you open the book: the background for everything you are about to read, as one piece.</p>
        <PrimerBody data={data} {...primerProps} lead />
        <div className="rise mt-12 rounded-2xl border border-border bg-card/60 px-6 py-6">
          <p className="font-display text-xl">Ready for the book?</p>
          <p className="mt-1 text-sm text-muted-foreground">Read the pages in your physical copy. This context stays here whenever you want it.</p>
          <button onClick={beginReading} disabled={!data.primer || begin.isPending} data-testid="button-begin-reading"
            className="mt-5 inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-medium text-primary-foreground transition hover:brightness-105 active:scale-95 disabled:opacity-40">
            <BookOpen className="h-4 w-4" /> {begin.isPending ? "Starting..." : "Start reading"}
          </button>
          {stageErr}
        </div>
      </div>
    );
  } else if (isPages && session.status === "reading") {
    stageKey = "reading";
    body = (
      <>
        <Notice title="Now, the book." text="Read the pages in your own copy, at your own pace. You can close this and come back any time; Medha keeps your place.">
          <button onClick={finishReading} disabled={finish.isPending} data-testid="button-finish-reading"
            className="mt-6 inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-medium text-primary-foreground transition hover:brightness-105 active:scale-95 disabled:opacity-50">
            <Check className="h-4 w-4" /> {finish.isPending ? "Saving..." : "I've finished reading"}
          </button>
          {stageErr}
        </Notice>
        <PrimerDrawer data={data} {...primerProps} />
      </>
    );
  } else if (session.status === "reading") {
    body = (
      <Notice title="Still reading." text="Finish the chapter first, then explain it back.">
        <Link href={`/read/${session.chapterId}`} data-testid="link-resume-reading" className="mt-6 inline-flex rounded-full bg-primary px-6 py-3 text-sm font-medium text-primary-foreground transition hover:brightness-105 active:scale-95">Return to the chapter</Link>
      </Notice>
    );
  } else if (analysis) {
    body = <Results analysis={analysis} transcript={data.transcript} id={id} data={data} />;
  } else if (work.kind === "saving" || work.kind === "processing") {
    body = (
      <Notice title={work.kind === "saving" ? "Saving your words." : "Listening back."} text={work.kind === "saving" ? "Holding on to the conversation." : "Gathering what you locked in and what slipped past. This can take a minute."} pending />
    );
  } else if (work.kind === "error") {
    const pending = readPending(id);
    body = (
      <Notice title="A pause in the line." text={work.message} tone="error">
        <button data-testid="button-retry-save" onClick={() => {
          if (work.retry === "attach" && pending) void finalize(pending); else void runAnalyze();
        }} className="mt-6 inline-flex items-center gap-2 rounded-full border border-primary/50 px-6 py-3 text-sm text-primary transition hover:bg-primary hover:text-primary-foreground active:scale-95">
          <RotateCcw className="h-4 w-4" /> Try again
        </button>
      </Notice>
    );
  } else if (hasCid) {
    body = (
      <Notice title="Your conversation is saved." text={data.explanationError ?? (session.explanationStatus === "failed" ? "The reflection did not finish last time." : "The reflection has not been prepared yet.")}>
        <button data-testid="button-recover" onClick={() => void runAnalyze()}
          className="mt-6 inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-medium text-primary-foreground transition hover:brightness-105 active:scale-95">
          <RotateCcw className="h-4 w-4" /> Recover saved conversation
        </button>
      </Notice>
    );
  } else {
    body = (
      <ConversationProvider>
        <VoiceRoom key={id} sessionId={id} chapterTitle={session.chapterTitle}
          autoStart={autoStart && !isPages}
          onAutoStartConsumed={() => { setAutoStart(false); navigate(`/sessions/${id}`, { replace: true }); }}
          onFinished={(p) => void finalize(p)} />
      </ConversationProvider>
    );
  }

  return (
    <Shell right={back}>
      <header className="rise mt-10">
        <p className="text-xs text-primary">{data.bookTitle}</p>
        <h1 className="font-display mt-2 text-3xl leading-tight" data-testid="text-session-chapter">{isPages ? [sessionName(session), pageRange(session)].filter(Boolean).join(", ") : session.chapterTitle}</h1>
        <p className="mt-2 font-mono text-xs text-muted-foreground" data-testid="text-session-meta">
          {formatSessionDate(session.startedAt)} <span className="text-foreground/30">·</span>{" "}
          {session.source === "pages" ? (
            session.captureId
              ? <Link href={`/captures/${session.captureId}`} className="text-primary underline-offset-4 hover:underline" data-testid="link-source-capture">Uploaded pages</Link>
              : <span className="text-foreground">Uploaded pages</span>
          ) : <>read for <span className="text-foreground">{formatDuration(session.durationSeconds)}</span></>}
        </p>
      </header>
      <Steps at={session.status === "prepared" ? 0 : session.status === "reading" ? 1 : analysis ? 3 : 2} />
      <div key={stageKey || (analysis ? "r" : work.kind + (hasCid ? "c" : ""))} className="fade-in">{body}</div>
      {isPages && session.status === "read" && <PrimerDrawer data={data} {...primerProps} />}
    </Shell>
  );
}

const STEPS = ["Set the scene", "Read", "Explain it back", "Done"];
/** Where you are in a session and what comes next. One thing at a time. */
function Steps({ at }: { at: number }) {
  return (
    <ol className="mt-6 grid grid-cols-4 gap-1.5" aria-label="Steps in this session" data-testid="steps">
      {STEPS.map((name, i) => (
        <li key={name} aria-current={i === at ? "step" : undefined}>
          <span className={`block h-1.5 rounded-full ${i < at || at === 3 ? "bg-[var(--route)]" : i === at ? "bg-foreground" : "bg-border"}`} />
          <span className={`mt-1.5 block text-xs leading-tight ${i === at ? "font-semibold text-foreground" : "text-muted-foreground"}`}>{name}</span>
        </li>
      ))}
    </ol>
  );
}

function Notice({ title, text, children, pending, tone }: { title: string; text: string; children?: React.ReactNode; pending?: boolean; tone?: "error" }) {
  return (
    <div className={`rise mt-10 rounded-2xl border ${tone === "error" ? "border-destructive/40" : "border-border"} bg-card/60 px-6 py-10 text-center`} data-testid="status-session">
      {pending && <div className="mx-auto mb-6 flex h-6 items-end justify-center gap-1">{[0, 1, 2, 3].map((i) => <span key={i} className="bar-listen w-1 rounded-full bg-primary" style={{ height: 22, animationDelay: `${i * 140}ms` }} />)}</div>}
      <p className="font-display text-2xl">{title}</p>
      <p className="mx-auto mt-2 max-w-xs text-sm text-muted-foreground">{text}</p>
      {children}
    </div>
  );
}

function SessionCard({ id }: { id: number }) {
  const card = useGetCard(id, { query: { queryKey: getGetCardQueryKey(id), retry: 1 } });
  if (card.isError) return <p className="text-sm text-muted-foreground" data-testid="status-card-error">Your reading map could not be drawn. <button onClick={() => card.refetch()} className="underline underline-offset-4">Try again</button></p>;
  if (!card.data) return <div className="skeleton mx-auto aspect-[4/5] w-full max-w-sm" />;
  return <ReadingCard card={card.data} />;
}

function Results({ analysis, transcript, id, data }: { analysis: SessionAnalysis; transcript: TranscriptTurn[]; id: number; data: SessionDetail }) {
  const [open, setOpen] = useState(false);
  const anchors = useMemo(() => new Set(analysis.concepts_locked_in.map((c) => slug(c.name))), [analysis]);
  return (
    <div className="mt-10 space-y-12" data-testid="section-results">
      <Sketch data={data} caption={analysis.visual_caption}
        title={analysis.visual_title || (data.session.source === "pages" ? [sessionName(data.session), pageRange(data.session)].filter(Boolean).join(", ") : data.session.chapterTitle)} />

      <section>
        <h2 className="font-display text-xl">How far you are</h2>
        <div className="mt-4"><SessionCard id={id} /></div>
      </section>

      <section>
        <h2 className="font-display text-xl">In your words</h2>
        <p className="mt-3 font-serif text-xl leading-relaxed" data-testid="text-takeaway">{analysis.takeaway}</p>
      </section>

      <section className="rise" style={{ animationDelay: "100ms" }}>
        <h2 className="font-display text-xl">What stuck</h2>
        {analysis.concepts_locked_in.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">Nothing stuck firmly this time. The pages will still be there.</p>
        ) : (
          <ul className="mt-4 space-y-2">
            {analysis.concepts_locked_in.map((c, i) => (
              <li key={i} id={slug(c.name)} className="scroll-mt-24 rounded-xl border-l-2 border-primary bg-card/60 px-4 py-3 target:bg-primary/10" data-testid={`card-concept-${i}`}>
                <p className="text-[15px]">{c.name}</p>
                {c.related_concepts.length > 0 && (
                  <p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                    <span className="font-mono">links to</span>
                    {c.related_concepts.map((r, j) => anchors.has(slug(r))
                      ? <a key={j} href={`#${slug(r)}`} className="text-primary underline-offset-4 hover:underline" data-testid={`link-related-${i}-${j}`}>{r}</a>
                      : <span key={j}>{r}</span>)}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {analysis.concepts_missed.length > 0 && (
        <section className="rise" style={{ animationDelay: "180ms" }}>
          <h2 className="font-display text-xl">Worth another look</h2>
          <ul className="mt-4 flex flex-wrap gap-2">
            {analysis.concepts_missed.map((m, i) => (
              <li key={i} className="rounded-full border border-dashed border-border px-3.5 py-1.5 text-sm text-muted-foreground" data-testid={`text-missed-${i}`}>{m}</li>
            ))}
          </ul>
        </section>
      )}

      <section className="rise rounded-2xl bg-primary px-6 py-6 text-primary-foreground" style={{ animationDelay: "260ms" }}>
        <p className="text-xs opacity-70">Carry this question</p>
        <p className="font-display mt-2 text-xl leading-snug" data-testid="text-challenge">{analysis.challenge_question}</p>
      </section>

      <section className="rise" style={{ animationDelay: "320ms" }}>
        <button onClick={() => setOpen((o) => !o)} data-testid="button-toggle-transcript"
          className="flex w-full items-center justify-between border-y border-border py-4 text-left">
          <span className="font-display text-lg">Transcript <span className="font-mono text-xs text-muted-foreground">{transcript.length} turns</span></span>
          <ChevronDown className={`h-4 w-4 text-muted-foreground transition-transform duration-300 ${open ? "rotate-180" : ""}`} />
        </button>
        {open && (
          <ol className="fade-in mt-4 space-y-4" data-testid="list-transcript">
            {transcript.length === 0 && <li className="text-sm text-muted-foreground">No transcript was recorded.</li>}
            {transcript.map((t, i) => (
              <li key={i} className={t.role === "user" ? "pl-6" : "pr-6"}>
                <p className={`font-mono text-xs ${t.role === "user" ? "text-primary" : "text-muted-foreground"}`}>{t.role === "user" ? "You" : "Medha"}</p>
                <p className={`mt-1 text-[15px] leading-relaxed ${t.role === "user" ? "font-serif text-foreground" : "text-foreground/75"}`}>{t.message}</p>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
