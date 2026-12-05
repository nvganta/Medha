import { useRef, useState } from "react";
import { useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  extractCapturePages, confirmCapture, getCapture,
  getGetCaptureQueryKey, getListCapturesQueryKey, getGetBookQueryKey, type PageCapture,
} from "@workspace/api-client-react";
import { AlertTriangle, Camera, ImagePlus, Sparkles } from "lucide-react";
import { CaptureDisclosure } from "@/components/capture/disclosure";
import { PhotoTray } from "@/components/capture/photo-tray";
import { FilePick } from "@/components/capture/file-pick";
import { usePhotoQueue } from "@/hooks/use-photo-queue";
import { MAX_PAGES_TOTAL, MAX_PER_EXTRACT } from "@/lib/photos";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Add photos, tap once, get context for the whole reading. No page-by-page review. */
export function QuickCapture({ capture }: { capture: PageCapture }) {
  const id = capture.id;
  const qc = useQueryClient();
  const [, navigate] = useLocation();
  const [title, setTitle] = useState(capture.title);
  const [pageFrom, setPageFrom] = useState("");
  const [pageTo, setPageTo] = useState("");
  const [more, setMore] = useState(false);
  const [stage, setStage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const running = useRef(false);
  const queue = usePhotoQueue(capture.pages.map((p) => p.id), capture.pages.length);
  const { photos } = queue;
  const busy = stage !== null;
  const total = capture.pages.length + photos.length;

  const addFiles = async (list: FileList | null) => {
    setError(null);
    const errs = await queue.add(list);
    if (errs.length) setError(errs.join(" "));
  };

  const go = async () => {
    if (running.current || total === 0) return;
    running.current = true; setError(null);
    try {
      let current = capture;
      let left = [...photos];
      const all = left.length;
      while (left.length) {
        const batch = left.slice(0, MAX_PER_EXTRACT);
        const from = all - left.length + 1;
        setStage(all === 1 ? "Reading your page" : `Reading pages ${from} to ${from + batch.length - 1} of ${all}`);
        current = await extractCapturePages(id, { photos: batch });
        for (let i = 0; current.extractionStatus === "processing" && i < 60; i++) { await wait(2500); current = await getCapture(id); }
        qc.setQueryData(getGetCaptureQueryKey(id), current);
        const stored = new Set(current.pages.map((p) => p.id));
        if (batch.some((p) => !stored.has(p.id))) {
          throw new Error(current.error ?? "Some photos could not be read. Try again, or retake them flat and well lit.");
        }
        left = left.slice(batch.length);
      }
      const readable = current.pages.filter((p) => p.text.trim().length > 0);
      if (readable.length === 0) throw new Error("No readable text was found in these photos. Retake them flat, close and well lit.");
      setStage("Putting your context together");
      const done = await confirmCapture(id, { title: title.trim().slice(0, 200), pages: readable.map((p) => ({ id: p.id, text: p.text })),
        pageFrom: Number(pageFrom) >= 1 ? Number(pageFrom) : null, pageTo: Number(pageTo) >= 1 ? Number(pageTo) : null });
      qc.setQueryData(getGetCaptureQueryKey(id), done);
      qc.invalidateQueries({ queryKey: getListCapturesQueryKey() });
      qc.invalidateQueries({ queryKey: getGetBookQueryKey(done.bookId) });
      if (done.sessionId) navigate(`/sessions/${done.sessionId}`);
    } catch (e) {
      const fresh = await getCapture(id).catch(() => null);
      if (fresh) qc.setQueryData(getGetCaptureQueryKey(id), fresh);
      setError(e instanceof Error && e.message && !/fetch|network|HTTP/i.test(e.message) ? e.message : "That did not go through. Your photos are still here; try again.");
    } finally { running.current = false; setStage(null); }
  };

  return (
    <div>
      <header className="rise mt-10">
        <p className="text-xs text-primary">{capture.bookTitle}</p>
        <h1 className="font-display mt-2 text-3xl leading-tight">What are you about to read?</h1>
        <p className="mt-3 max-w-md text-[15px] leading-relaxed text-muted-foreground">Photograph the pages. Then tap the button.</p>
      </header>

      <section className="rise mt-8" style={{ animationDelay: "60ms" }}>
        <div className="grid grid-cols-2 gap-3">
          <FilePick label="Take photo" icon={<Camera className="h-5 w-5" />} testid="input-camera" camera disabled={busy || queue.preparing || queue.room <= 0} onFiles={addFiles} />
          <FilePick label="From gallery" icon={<ImagePlus className="h-5 w-5" />} testid="input-gallery" disabled={busy || queue.preparing || queue.room <= 0} onFiles={addFiles} />
        </div>
        <p className="mt-3 text-xs text-muted-foreground" data-testid="status-capture">
          {total === 0 ? `Up to ${MAX_PAGES_TOTAL} pages, in reading order.` : `${total} ${total === 1 ? "page" : "pages"} in this reading${capture.pages.length ? ` · ${capture.pages.length} already read` : ""}`}
        </p>
        {queue.preparing && <p className="mt-2 text-xs text-muted-foreground" data-testid="status-preparing">Preparing photos on this device...</p>}
        <PhotoTray photos={photos} startNumber={capture.pages.length + 1} disabled={busy} onMove={queue.move} onRemove={queue.remove} />
      </section>

      <button type="button" onClick={() => setMore((o) => !o)} aria-expanded={more} data-testid="button-more-options"
        className="mt-6 min-h-11 text-[15px] text-muted-foreground underline underline-offset-4 hover:text-foreground">
        {more ? "Hide options" : "Add page numbers or a name (optional)"}
      </button>
      {more && <div className="fade-in">
      <fieldset className="mt-3" disabled={busy}>
        <legend className="text-sm font-semibold">Which pages are these? <span className="font-normal text-muted-foreground">(optional)</span></legend>
        <div className="mt-2 flex items-center gap-2">
          <label className="block"><span className="sr-only">From page</span>
            <input value={pageFrom} inputMode="numeric" placeholder="From" onChange={(e) => setPageFrom(e.target.value.replace(/\D/g, "").slice(0, 5))} data-testid="input-page-from"
              className="w-24 rounded-xl border border-border bg-background/60 px-4 py-3 tabular-nums outline-none focus:border-primary/60" /></label>
          <span className="text-muted-foreground">to</span>
          <label className="block"><span className="sr-only">To page</span>
            <input value={pageTo} inputMode="numeric" placeholder="To" onChange={(e) => setPageTo(e.target.value.replace(/\D/g, "").slice(0, 5))} data-testid="input-page-to"
              className="w-24 rounded-xl border border-border bg-background/60 px-4 py-3 tabular-nums outline-none focus:border-primary/60" /></label>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">Leave these empty and Medha reads the page numbers printed on your photos. This is how it tracks how far you are.</p>
      </fieldset>

      <label className="mt-6 block">
        <span className="text-sm font-semibold">Name this session <span className="font-normal text-muted-foreground">(optional)</span></span>
        <input value={title} disabled={busy} maxLength={200} onChange={(e) => setTitle(e.target.value)} data-testid="input-capture-title"
          placeholder="e.g. Chapter 3" className="mt-2 w-full rounded-xl border border-border bg-background/60 px-4 py-3 outline-none focus:border-primary/60" />
      </label>

      </div>}

      {error && (
        <div className="fade-in mt-5 flex gap-2 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive" role="alert" data-testid="status-error">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
        </div>
      )}

      <button onClick={() => void go()} disabled={busy || total === 0 || queue.preparing} data-testid="button-get-context"
        className="mt-6 flex min-h-14 w-full items-center justify-center gap-2.5 rounded-2xl bg-primary px-5 py-4 font-medium text-primary-foreground transition hover:brightness-105 active:scale-[0.98] disabled:opacity-40">
        {busy ? <span className="breathe h-2 w-2 rounded-full bg-primary-foreground" /> : <Sparkles className="h-4 w-4" />}
        <span role="status" aria-live="polite">{stage ?? (total > 1 ? `Get context for these ${total} pages` : "Get my context")}</span>
      </button>
      {busy && <p className="mt-3 text-center text-xs text-muted-foreground">This takes about half a minute. Keep this page open.</p>}
      <CaptureDisclosure className="mt-8" />
    </div>
  );
}
