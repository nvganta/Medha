import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  usePreparePrimer, useNarratePrimer, getGetSessionQueryKey, type SessionDetail, type ReadingPrimer,
} from "@workspace/api-client-react";
import { ChevronDown, Headphones, RotateCcw } from "lucide-react";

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

  const needs = !!data && data.session.source === "pages" && data.session.status !== "read" && data.primerStatus === "idle" && !data.primer;
  useEffect(() => {
    if (needs && !requested.current) { requested.current = true; void requestRef.current(); }
  }, [needs]);

  return { retry: () => void request(), pending: prepare.isPending, error };
}

export function PrimerBody({ data, onRetry, pending, requestError }: {
  data: SessionDetail; onRetry: () => void; pending: boolean; requestError: string | null;
}) {
  const p = data.primer;
  if (p) return <PrimerText primer={p} sessionId={data.session.id} />;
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
      <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-primary">Writing your background</p>
      <div className="skeleton h-4 w-full" /><div className="skeleton h-4 w-11/12" /><div className="skeleton h-4 w-4/5" />
      <div className="skeleton mt-6 h-16 w-full" /><div className="skeleton h-16 w-full" />
      <p className="pt-2 text-sm text-muted-foreground">Usually under a minute. You can stay here; it appears on its own.</p>
    </div>
  );
}

function PrimerText({ primer, sessionId }: { primer: ReadingPrimer; sessionId: number }) {
  return (
    <article className="space-y-8" data-testid="section-primer">
      <section className="rise">
        <p className="text-[11px] uppercase tracking-[0.25em] text-muted-foreground">Background</p>
        <p className="mt-3 whitespace-pre-wrap font-serif text-[17px] leading-relaxed text-foreground/90" data-testid="text-primer-background">{primer.background}</p>
      </section>
      {primer.terms.length > 0 && (
        <section className="rise" style={{ animationDelay: "80ms" }}>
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
      <section className="rise rounded-2xl border border-primary/30 bg-primary/5 px-5 py-5" style={{ animationDelay: "140ms" }}>
        <p className="text-[11px] uppercase tracking-[0.25em] text-primary">Read with this in mind</p>
        <p className="font-display mt-2 text-lg leading-snug" data-testid="text-primer-lens">{primer.reading_lens}</p>
      </section>
      <Listen sessionId={sessionId} />
    </article>
  );
}

function Listen({ sessionId }: { sessionId: number }) {
  const narrate = useNarratePrimer();
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const urlRef = useRef<string | null>(null);
  useEffect(() => () => { if (urlRef.current) URL.revokeObjectURL(urlRef.current); }, []);

  const load = async () => {
    setError(null);
    try {
      const blob = await narrate.mutateAsync({ id: sessionId });
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
      const u = URL.createObjectURL(blob);
      urlRef.current = u; setUrl(u);
    } catch {
      setError("The audio could not be prepared. The text above is complete on its own.");
    }
  };

  return (
    <section className="rise" style={{ animationDelay: "200ms" }} data-testid="section-listen">
      {url ? (
        <audio controls autoPlay src={url} className="w-full" data-testid="audio-primer" />
      ) : (
        <button onClick={() => void load()} disabled={narrate.isPending} data-testid="button-listen-primer"
          className="inline-flex items-center gap-2 rounded-full border border-border px-5 py-2.5 text-sm transition hover:border-primary/50 hover:text-primary active:scale-95 disabled:opacity-60">
          <Headphones className="h-4 w-4" /> {narrate.isPending ? "Preparing audio..." : "Listen instead"}
        </button>
      )}
      {error && <p className="mt-2 text-sm text-destructive" data-testid="status-listen-error">{error}</p>}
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
