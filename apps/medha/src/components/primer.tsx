import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  usePreparePrimer, useNarratePrimer, useGenerateCard, getGetSessionQueryKey, type SessionDetail, type ReadingPrimer,
} from "@workspace/api-client-react";
import { ConversationProvider } from "@elevenlabs/react";
import { ChevronDown, MessageCircle, Pause, Play, RotateCcw, X } from "lucide-react";
import { VoiceRoom } from "@/components/voice-room";

/** Requests the primer once when idle; parent polls while processing. */
export function usePrimerRequest(data: SessionDetail | undefined, id: number) {
  const qc = useQueryClient();
  const prepare = usePreparePrimer();
  const prepRef = useRef(prepare.mutateAsync); prepRef.current = prepare.mutateAsync;
  const requested = useRef(false);
  const [error, setError] = useState<string | null>(null);

  const request = async () => {
    setError(null);
    try {
      const d = await prepRef.current({ id });
      qc.setQueryData(getGetSessionQueryKey(id), d);
    } catch {
      setError("Could not reach the server to prepare your context.");
    }
  };
  const requestRef = useRef(request); requestRef.current = request;

  const needs = !!data && data.session.status !== "read" && data.primerStatus === "idle" && !data.primer;
  useEffect(() => {
    if (needs && !requested.current) { requested.current = true; void requestRef.current(); }
  }, [needs]);

  return { retry: () => void request(), pending: prepare.isPending, error };
}

export function PrimerBody({ data, onRetry, pending, requestError, lead = false }: {
  data: SessionDetail; onRetry: () => void; pending: boolean; requestError: string | null;
  /** Before reading: prepare the voice note straight away and offer the conversation. */
  lead?: boolean;
}) {
  const p = data.primer;
  if (p) return <PrimerText primer={p} data={data} sessionId={data.session.id} chapterTitle={data.session.chapterTitle} lead={lead && data.session.status !== "read"} />;
  if (data.primerStatus === "failed" || requestError) {
    return (
      <div className="rise rounded-2xl border border-destructive/40 bg-card/60 px-6 py-8 text-center" data-testid="status-primer-error">
        <p className="font-display text-xl">The background did not come together.</p>
        <p className="mx-auto mt-2 max-w-xs text-sm text-muted-foreground">{requestError ?? data.primerError ?? "Something interrupted it. Your pages are safe."}</p>
        <button onClick={onRetry} disabled={pending} data-testid="button-retry-primer"
          className="mt-6 inline-flex items-center gap-2 rounded-full border border-primary/50 px-6 py-3 text-sm text-primary transition hover:bg-primary hover:text-primary-foreground active:scale-95 disabled:opacity-50">
          <RotateCcw className="h-4 w-4" /> {pending ? "Trying..." : "Try again"}
        </button>
      </div>
    );
  }
  return (
    <div className="fade-in space-y-3" data-testid="status-primer-loading">
      <p className="font-mono text-xs text-primary">Writing your background</p>
      <div className="skeleton h-4 w-full" /><div className="skeleton h-4 w-11/12" /><div className="skeleton h-4 w-4/5" />
      <div className="skeleton mt-6 h-16 w-full" /><div className="skeleton h-16 w-full" />
      <p className="pt-2 text-sm text-muted-foreground">Usually under a minute. You can stay here; it appears on its own.</p>
    </div>
  );
}

function PrimerText({ primer, data, sessionId, chapterTitle, lead }: { primer: ReadingPrimer; data: SessionDetail; sessionId: number; chapterTitle: string; lead: boolean }) {
  const [talking, setTalking] = useState(false);
  const [talked, setTalked] = useState(false);
  return (
    <article className="space-y-8" data-testid="section-primer">
      <VoiceNote sessionId={sessionId} autoLoad={lead} silenced={talking} />

      {lead && (talking ? (
        <section className="fade-in relative rounded-2xl border border-primary/30 bg-card/60 px-4 pb-6" data-testid="section-context-talk">
          <button onClick={() => { setTalking(false); }} aria-label="Close conversation" data-testid="button-close-context-talk"
            className="absolute right-2 top-2 flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground transition hover:text-foreground">
            <X className="h-4 w-4" />
          </button>
          <ConversationProvider>
            <VoiceRoom mode="context" sessionId={sessionId} chapterTitle={chapterTitle} autoStart
              onAutoStartConsumed={() => undefined} onFinished={() => { setTalking(false); setTalked(true); }} />
          </ConversationProvider>
        </section>
      ) : (
        <button onClick={() => setTalking(true)} data-testid="button-context-talk"
          className="rise flex min-h-14 w-full items-center gap-3 rounded-2xl border border-border bg-card/60 px-5 py-4 text-left transition hover:border-primary/50 active:scale-[0.98]" style={{ animationDelay: "60ms" }}>
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary"><MessageCircle className="h-4 w-4" /></span>
          <span className="min-w-0">
            <span className="block text-[15px]">{talked ? "Talk it through again" : "Or talk it through with Medha"}</span>
            <span className="block text-xs text-muted-foreground">Ask about the background out loud before you read.</span>
          </span>
        </button>
      ))}

      {primer.sketch_prompt && <Sketch data={data} draw={lead} />}

      <section className="rise" style={{ animationDelay: "100ms" }}>
        <p className="text-xs text-muted-foreground">Background</p>
        <p className="mt-3 whitespace-pre-wrap font-serif text-[17px] leading-relaxed text-foreground/90" data-testid="text-primer-background">{primer.background}</p>
      </section>
      {primer.terms.length > 0 && (
        <section className="rise" style={{ animationDelay: "140ms" }}>
          <h2 className="font-display text-xl">Words to know</h2>
          <dl className="mt-4 space-y-2">
            {primer.terms.map((t, i) => (
              <div key={i} className="rounded-xl border-l-2 border-primary bg-card/60 px-4 py-3" data-testid={`card-term-${i}`}>
                <dt className="text-[15px] text-foreground">{t.term}</dt>
                <dd className="mt-1 text-sm leading-relaxed text-muted-foreground">{t.meaning}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
      <section className="rise rounded-2xl border border-primary/30 bg-primary/5 px-5 py-5" style={{ animationDelay: "180ms" }}>
        <p className="text-xs text-primary">Watch for this</p>
        <p className="font-display mt-2 text-lg leading-snug" data-testid="text-primer-lens">{primer.reading_lens}</p>
      </section>
    </article>
  );
}

/** The context as a hand-drawn explainer sketch. Drawn once, before reading; kept with the session after. */
function Sketch({ data, draw }: { data: SessionDetail; draw: boolean }) {
  const id = data.session.id;
  const qc = useQueryClient();
  const generate = useGenerateCard();
  const [error, setError] = useState<string | null>(null);
  const [zoom, setZoom] = useState(false);
  const request = () => {
    setError(null);
    generate.mutate({ id }, {
      onSuccess: (d) => qc.setQueryData(getGetSessionQueryKey(id), d),
      onError: () => setError("Could not reach the server to draw the sketch."),
    });
  };
  const asked = useRef(false);
  useEffect(() => {
    if (!draw || asked.current || data.cardStatus !== "idle") return;
    asked.current = true;
    request();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draw, data.cardStatus]);

  const drawing = generate.isPending || data.cardStatus === "processing";
  const problem = !drawing && (error ?? (data.cardStatus === "failed" ? data.cardError ?? "The sketch could not be drawn." : null));
  if (data.cardStatus !== "complete" && !drawing && !problem) return null;
  return (
    <section data-testid="section-sketch">
      <h2 className="font-display text-xl">The picture</h2>
      {data.cardStatus === "complete" ? (
        <>
          <button type="button" onClick={() => setZoom(true)} className="mt-3 block w-full overflow-hidden rounded-lg border border-foreground/15 bg-white" aria-label="Enlarge the sketch" data-testid="button-zoom-sketch">
            <img src={`${import.meta.env.BASE_URL}api/sessions/${id}/card/image`} alt="A hand-drawn sketch of the setting, who is involved, and what to watch for in this reading." className="fade-in aspect-[3/2] w-full object-cover" data-testid="img-sketch" />
          </button>
          <p className="mt-2 text-xs text-muted-foreground">The setting, who is involved, and what to watch for. Tap to enlarge.</p>
          {zoom && (
            <div className="fade-in fixed inset-0 z-50 flex items-center justify-center bg-[rgba(23,35,29,.92)] p-3" role="dialog" aria-modal="true" aria-label="Sketch" onClick={() => setZoom(false)} data-testid="dialog-sketch">
              <img src={`${import.meta.env.BASE_URL}api/sessions/${id}/card/image`} alt="" className="max-h-full max-w-full rounded-md bg-white" />
              <button autoFocus onClick={() => setZoom(false)} aria-label="Close" className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-full bg-background text-foreground"><X className="h-5 w-5" /></button>
            </div>
          )}
        </>
      ) : drawing ? (
        <div className="mt-3" role="status" data-testid="status-sketch-drawing">
          <div className="skeleton aspect-[3/2] w-full" />
          <p className="mt-2 text-sm text-muted-foreground">Drawing a sketch of this reading. It takes about a minute; listen to the voice note meanwhile.</p>
        </div>
      ) : (
        <p className="mt-2 text-sm text-muted-foreground" data-testid="status-sketch-error">
          {problem} <button onClick={request} className="text-foreground underline underline-offset-4" data-testid="button-retry-sketch">Try again</button>
        </p>
      )}
    </section>
  );
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** The context as a voice note: one big play button, prepared ahead when it leads the page. */
function VoiceNote({ sessionId, autoLoad, silenced }: { sessionId: number; autoLoad: boolean; silenced: boolean }) {
  const narrate = useNarratePrimer();
  const narrateRef = useRef(narrate.mutateAsync); narrateRef.current = narrate.mutateAsync;
  const audio = useRef<HTMLAudioElement>(null);
  const urlRef = useRef<string | null>(null);
  const loading = useRef<Promise<boolean> | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [length, setLength] = useState(0);
  useEffect(() => () => { if (urlRef.current) URL.revokeObjectURL(urlRef.current); }, []);

  const load = () => {
    if (urlRef.current) return Promise.resolve(true);
    loading.current ??= (async () => {
      setError(null);
      try {
        const blob = await narrateRef.current({ id: sessionId });
        const u = URL.createObjectURL(blob);
        urlRef.current = u; setUrl(u);
        return true;
      } catch {
        setError("The voice note could not be prepared. The written context below is complete on its own.");
        loading.current = null;
        return false;
      }
    })();
    return loading.current;
  };
  const loadRef = useRef(load); loadRef.current = load;
  useEffect(() => { if (autoLoad) void loadRef.current(); }, [autoLoad]);
  useEffect(() => { if (silenced) audio.current?.pause(); }, [silenced]);

  const [wantPlay, setWantPlay] = useState(false);
  useEffect(() => {
    if (!url || !wantPlay) return;
    setWantPlay(false);
    audio.current?.play().catch(() => undefined); // if the browser refuses, the button is ready for a second tap
  }, [url, wantPlay]);

  const toggle = () => {
    const el = audio.current;
    if (url && el) { if (el.paused) void el.play().catch(() => undefined); else el.pause(); return; }
    setWantPlay(true); void load();
  };
  const preparing = !url && (narrate.isPending || wantPlay);

  return (
    <section className="rise rounded-2xl bg-primary px-5 py-5 text-primary-foreground" data-testid="section-listen">
      <div className="flex items-center gap-4">
        <button onClick={toggle} disabled={preparing && wantPlay} aria-label={playing ? "Pause voice note" : "Play voice note"} data-testid="button-listen-primer"
          className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-primary-foreground text-primary shadow-lg transition hover:scale-105 active:scale-95 disabled:opacity-70">
          {preparing ? <span className="flex h-5 items-end gap-0.5">{[0, 1, 2].map((i) => <span key={i} className="bar-listen w-1 rounded-full bg-primary" style={{ height: 18, animationDelay: `${i * 140}ms` }} />)}</span>
            : playing ? <Pause className="h-6 w-6 fill-current" /> : <Play className="ml-1 h-6 w-6 fill-current" />}
        </button>
        <div className="min-w-0 flex-1">
          <p className="text-xs opacity-70">Voice note</p>
          <p className="font-display text-xl leading-snug">{playing ? "Setting the scene" : "Hear it before you read"}</p>
          <p className="mt-0.5 text-xs opacity-80" role="status" aria-live="polite" data-testid="status-voice-note">
            {error ? "Unavailable right now" : preparing ? "Preparing your voice note..." : url ? (length ? `${clock(time)} / ${clock(length)}` : "Ready") : "About a minute"}
          </p>
        </div>
      </div>
      {url && (
        <input type="range" min={0} max={length || 1} step={0.1} value={time} aria-label="Voice note position" data-testid="input-voice-note-seek"
          onChange={(e) => { if (audio.current) audio.current.currentTime = Number(e.target.value); }}
          className="mt-4 h-1 w-full cursor-pointer accent-[hsl(var(--primary-foreground))]" />
      )}
      <audio ref={audio} src={url ?? undefined} preload="auto" data-testid="audio-primer"
        onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)}
        onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setLength(Number.isFinite(e.currentTarget.duration) ? e.currentTarget.duration : 0)} />
      {error && <p className="mt-3 text-sm opacity-90" data-testid="status-listen-error">{error} <button onClick={() => { setWantPlay(true); void load(); }} className="underline underline-offset-4">Try again</button></p>}
    </section>
  );
}

/** Collapsible saved context, for reading and after completion. */
export function PrimerDrawer({ data, defaultOpen = false, onRetry, pending, requestError }: {
  data: SessionDetail; defaultOpen?: boolean; onRetry: () => void; pending: boolean; requestError: string | null;
}) {
  const [open, setOpen] = useState(defaultOpen);
  if (!data.primer && data.session.status === "read") return null;
  return (
    <section className="mt-10">
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open} data-testid="button-toggle-primer"
        className="flex w-full items-center justify-between border-y border-border py-4 text-left">
        <span className="font-display text-lg">Your reading context</span>
        <ChevronDown className={`h-4 w-4 text-muted-foreground transition-transform duration-300 ${open ? "rotate-180" : ""}`} />
      </button>
      {open && <div className="fade-in mt-6"><PrimerBody data={data} onRetry={onRetry} pending={pending} requestError={requestError} /></div>}
    </section>
  );
}
