import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useGenerateCard, getGetSessionQueryKey, type SessionDetail } from "@workspace/api-client-react";
import { X } from "lucide-react";

/**
 * What the pages covered, as a hand-drawn explainer sketch. Shown with the reflection,
 * after reading and explaining; drawn once and kept with the session.
 */
export function Sketch({ data, title, caption }: { data: SessionDetail; title: string; caption?: string }) {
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
    if (asked.current || data.cardStatus !== "idle") return;
    asked.current = true;
    request();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.cardStatus]);

  const src = `${import.meta.env.BASE_URL}api/sessions/${id}/card/image?after=1`;
  const drawing = generate.isPending || data.cardStatus === "processing";
  const problem = !drawing && (error ?? (data.cardStatus === "failed" ? data.cardError ?? "The sketch could not be drawn." : null));
  return (
    <section data-testid="section-sketch">
      <h2 className="font-display text-2xl" data-testid="text-sketch-title">{title}</h2>
      {caption && <p className="mt-2 font-serif text-[17px] leading-relaxed text-muted-foreground" data-testid="text-sketch-caption">{caption}</p>}
      {data.cardStatus === "complete" ? (
        <>
          <button type="button" onClick={() => setZoom(true)} className="mt-4 block w-full overflow-hidden rounded-lg border border-foreground/15 bg-white" aria-label="Enlarge the sketch" data-testid="button-zoom-sketch">
            <img src={src} alt={`Hand-drawn sketch: ${title}.${caption ? ` ${caption}` : ""}`} className="fade-in aspect-[3/2] w-full object-cover" data-testid="img-sketch" />
          </button>
          <p className="mt-2 text-xs text-muted-foreground">Tap to enlarge.</p>
          {zoom && (
            <div className="fade-in fixed inset-0 z-50 flex items-center justify-center bg-[rgba(22,32,43,.92)] p-3" role="dialog" aria-modal="true" aria-label={title} onClick={() => setZoom(false)} data-testid="dialog-sketch">
              <img src={src} alt="" className="max-h-full max-w-full rounded-md bg-white" />
              <button autoFocus onClick={() => setZoom(false)} aria-label="Close" className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-full bg-background text-foreground"><X className="h-5 w-5" /></button>
            </div>
          )}
        </>
      ) : drawing ? (
        <div className="mt-4" role="status" data-testid="status-sketch-drawing">
          <div className="skeleton aspect-[3/2] w-full" />
          <p className="mt-2 text-sm text-muted-foreground">Drawing what you just read. It takes about half a minute.</p>
        </div>
      ) : problem ? (
        <p className="mt-3 text-sm text-muted-foreground" data-testid="status-sketch-error">
          {problem} <button onClick={request} className="text-foreground underline underline-offset-4" data-testid="button-retry-sketch">Try again</button>
        </p>
      ) : null}
    </section>
  );
}
