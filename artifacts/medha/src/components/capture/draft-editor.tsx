import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  useUpdateCapture, useExtractCapturePages, useConfirmCapture, updateCapture,
  getGetCaptureQueryKey, getListCapturesQueryKey, getGetBookQueryKey, type PageCapture,
} from "@workspace/api-client-react";
import { AlertTriangle, BookOpen, Camera, ImagePlus, RotateCcw, Save, ScanText } from "lucide-react";
import { CaptureDisclosure } from "@/components/capture/disclosure";
import { PhotoTray } from "@/components/capture/photo-tray";
import { PageEditor, type EditablePage } from "@/components/capture/page-editor";
import { FilePick } from "@/components/capture/file-pick";
import { LeaveDialog } from "@/components/capture/leave-dialog";
import { usePhotoQueue, moveItem } from "@/hooks/use-photo-queue";
import { useLeaveGuard } from "@/hooks/use-leave-guard";
import { recoveryAvailable, readRecovery, writeRecovery, clearRecovery, type RecoveredDraft } from "@/lib/draft-recovery";
import { MAX_PAGES_TOTAL, MAX_PER_EXTRACT, MAX_TOTAL_CHARS } from "@/lib/photos";

const applyRecovery = (c: PageCapture, r: RecoveredDraft): EditablePage[] => {
  const byId = new Map(c.pages.map((p) => [p.id, p]));
  return r.pages.filter((p) => byId.has(p.id)).map((p) => {
    const s = byId.get(p.id)!;
    return { id: p.id, name: s.name, text: p.text, warning: s.warning };
  });
};
const toEditable = (c: PageCapture): EditablePage[] => c.pages.map((p) => ({ id: p.id, name: p.name, text: p.text, warning: p.warning }));
type Notice = { tone: "error" | "info"; text: string } | null;

export function DraftEditor({ capture }: { capture: PageCapture }) {
  const id = capture.id;
  const qc = useQueryClient();
  const [, navigate] = useLocation();
  const update = useUpdateCapture();
  const extract = useExtractCapturePages();
  const confirm = useConfirmCapture();

  const [title, setTitle] = useState(capture.title);
  const [pages, setPages] = useState<EditablePage[]>(() => toEditable(capture));
  const [dirty, setDirty] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [phase, setPhase] = useState<"idle" | "saving" | "extracting" | "confirming">("idle");
  const confirming = useRef(false);
  const [storageOk] = useState(recoveryAvailable);
  const [conflict, setConflict] = useState<RecoveredDraft | null>(null);
  const baseRef = useRef(capture.updatedAt);
  const queue = usePhotoQueue(capture.pages.map((p) => p.id), pages.length);
  const { photos } = queue;

  const processing = capture.extractionStatus === "processing";
  const locked = phase !== "idle" || processing;

  const payload = () => ({ title: title.trim().slice(0, 200), pages: pages.map((p) => ({ id: p.id, text: p.text })) });
  // Latest state for unmount auto-save (browser back cannot be blocked).
  const latest = useRef({ dirty, payload: payload(), discard: false });
  latest.current = { ...latest.current, dirty, payload: payload() };

  const dirtyRef = useRef(dirty); dirtyRef.current = dirty;
  useEffect(() => {
    if (dirtyRef.current) return;
    baseRef.current = capture.updatedAt;
    setTitle(capture.title);
    setPages(toEditable(capture));
  }, [capture.updatedAt, capture]);

  // Restore unsaved text from this tab once per capture.
  useEffect(() => {
    const r = readRecovery(id);
    if (!r) return;
    if (r.baseUpdatedAt === capture.updatedAt) {
      setTitle(r.title); setPages(applyRecovery(capture, r));
      setDirty(true); dirtyRef.current = true;
      setNotice({ tone: "info", text: "Recovered unsaved edits in this tab. Save draft to keep them." });
    } else {
      setConflict(r);
    }
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Mirror unsaved text (never photos) into this tab's sessionStorage.
  useEffect(() => {
    if (!dirty || !storageOk) return;
    writeRecovery(id, { title, pages: pages.map((p) => ({ id: p.id, text: p.text })), baseUpdatedAt: baseRef.current });
  }, [dirty, title, pages, id, storageOk]);

  const store = useCallback((c: PageCapture) => {
    qc.setQueryData(getGetCaptureQueryKey(id), c);
    qc.invalidateQueries({ queryKey: getListCapturesQueryKey() });
  }, [qc, id]);

  useEffect(() => () => {
    const l = latest.current;
    if (!l.dirty || l.discard) return;
    void updateCapture(id, l.payload).then((c) => {
      clearRecovery(id);
      qc.setQueryData(getGetCaptureQueryKey(id), c);
      qc.invalidateQueries({ queryKey: getListCapturesQueryKey() });
    }).catch(() => undefined); // text remains in sessionStorage for recovery
  }, [id, qc]);

  const guard = useLeaveGuard(dirty || photos.length > 0);

  const save = async (): Promise<boolean> => {
    setPhase("saving"); setNotice(null);
    try {
      const c = await update.mutateAsync({ id, data: payload() });
      setDirty(false); dirtyRef.current = false; latest.current.dirty = false;
      clearRecovery(id); setConflict(null); baseRef.current = c.updatedAt;
      store(c); setTitle(c.title); setPages(toEditable(c));
      return true;
    } catch {
      setNotice({ tone: "error", text: "Your edits could not be saved. They are still here; try again." });
      return false;
    } finally { setPhase("idle"); }
  };

  const addFiles = async (list: FileList | null) => {
    setNotice(null);
    const errs = await queue.add(list);
    if (errs.length) setNotice({ tone: "error", text: errs.join(" ") });
  };

  const reportBatch = (c: PageCapture | null, batchIds: string[]) => {
    const storedIds = new Set(c?.pages.map((p) => p.id) ?? []);
    const missing = batchIds.filter((b) => !storedIds.has(b)).length;
    if (c?.extractionStatus === "processing") setNotice({ tone: "info", text: "Still reading on the server. This page updates when it is done." });
    else if (missing === 0) setNotice(null);
    else setNotice({ tone: "error", text: (c?.error ?? `${missing} of ${batchIds.length} photos were not read.`) + " They are still queued; retrying is safe and will not duplicate pages." });
  };

  const runExtract = async () => {
    if (photos.length === 0 || locked) return;
    if (dirty && !(await save())) return;
    const batch = photos.slice(0, MAX_PER_EXTRACT);
    const batchIds = batch.map((b) => b.id);
    setPhase("extracting"); setNotice(null);
    try {
      const c = await extract.mutateAsync({ id, data: { photos: batch } });
      store(c); reportBatch(c, batchIds);
    } catch {
      // Ask the server before any re-send so a lost response is never billed twice.
      const r = await qc.fetchQuery<PageCapture>({ queryKey: getGetCaptureQueryKey(id), staleTime: 0 }).catch(() => null);
      if (r) store(r);
      reportBatch(r, batchIds);
      if (!r) setNotice({ tone: "error", text: "The connection dropped. Your photos are still queued; retrying is safe." });
    } finally { setPhase("idle"); }
  };

  const nonEmpty = pages.length > 0 && pages.every((p) => p.text.trim().length > 0);
  const totalChars = pages.reduce((n, p) => n + p.text.length, 0);
  const canConfirm = !locked && nonEmpty && totalChars <= MAX_TOTAL_CHARS && photos.length === 0;

  const runConfirm = async () => {
    if (!canConfirm || confirming.current) return;
    confirming.current = true; setPhase("confirming"); setNotice(null);
    try {
      const c = await confirm.mutateAsync({ id, data: payload() });
      setDirty(false); dirtyRef.current = false; latest.current.dirty = false;
      clearRecovery(id);
      store(c);
      qc.invalidateQueries({ queryKey: getGetBookQueryKey(c.bookId) });
      if (c.sessionId) navigate(`/sessions/${c.sessionId}`);
    } catch {
      setNotice({ tone: "error", text: "Could not confirm. Nothing was lost; try again." });
    } finally { confirming.current = false; setPhase("idle"); }
  };

  const edit = (fn: (p: EditablePage[]) => EditablePage[]) => { setPages(fn); setDirty(true); };
  const busyLabel = phase === "extracting" || processing;
  const hint = photos.length > 0 ? " · read or remove the queued photos to confirm" : !nonEmpty && pages.length ? " · fill or remove empty pages" : "";

  return (
    <div>
      <header className="rise mt-10">
        <p className="text-[11px] uppercase tracking-[0.25em] text-primary">{capture.bookTitle}</p>
        <input value={title} disabled={locked} maxLength={200} onChange={(e) => { setTitle(e.target.value); setDirty(true); }}
          placeholder="Name this reading, e.g. Chapter 3, pages 41 to 46" data-testid="input-capture-title"
          className="font-display mt-2 w-full border-b border-transparent bg-transparent text-3xl leading-tight outline-none transition placeholder:text-muted-foreground/40 focus:border-primary/50" />
        <p className="mt-2 font-mono text-xs text-muted-foreground" data-testid="status-capture">
          Draft · {pages.length}/{MAX_PAGES_TOTAL} pages{dirty ? " · unsaved edits" : ""}{photos.length ? ` · ${photos.length} queued` : ""}
        </p>
      </header>

      {!storageOk && (
        <p className="mt-4 flex gap-2 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive" data-testid="status-recovery-unavailable">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> This browser blocks tab storage, so unsaved edits cannot be recovered after leaving. Save draft often.
        </p>
      )}
      {conflict && (
        <div className="fade-in mt-4 rounded-xl border border-primary/40 bg-primary/10 px-4 py-3 text-sm" data-testid="status-recovery-conflict">
          <p className="text-primary">Recovered unsaved edits in this tab, but the saved draft changed since they were made.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button data-testid="button-recovery-use" disabled={locked} onClick={() => {
              setTitle(conflict.title); setPages(applyRecovery(capture, conflict));
              baseRef.current = capture.updatedAt; setDirty(true); dirtyRef.current = true; setConflict(null);
            }} className="rounded-full bg-primary px-4 py-2 text-primary-foreground disabled:opacity-50">Recover my edits</button>
            <button data-testid="button-recovery-discard" onClick={() => { clearRecovery(id); setConflict(null); }}
              className="rounded-full border border-border px-4 py-2">Use saved text</button>
          </div>
        </div>
      )}

      <section className="rise mt-8 rounded-2xl border border-border bg-card/40 p-4 sm:p-5" style={{ animationDelay: "60ms" }}>
        <h2 className="font-display text-xl">Add pages</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Add photos in reading order. Order matters: Medha only reads what is in the photos and never fills in pages between them. Up to {MAX_PER_EXTRACT} at a time.
        </p>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <FilePick label="Take photo" icon={<Camera className="h-5 w-5" />} testid="input-camera" camera disabled={locked || queue.preparing || queue.room <= 0} onFiles={addFiles} />
          <FilePick label="From gallery" icon={<ImagePlus className="h-5 w-5" />} testid="input-gallery" disabled={locked || queue.preparing || queue.room <= 0} onFiles={addFiles} />
        </div>
        <p className="mt-3 text-xs text-muted-foreground">JPEG, PNG, WebP, HEIC and HEIF. iPhone photos are converted automatically on your device.</p>
        {queue.preparing && <p className="mt-3 text-xs text-muted-foreground" data-testid="status-preparing">Preparing photos on this device. HEIC photos may take a moment...</p>}
        <PhotoTray photos={photos} startNumber={pages.length + 1} disabled={locked} onMove={queue.move} onRemove={queue.remove} />
        {photos.length > 0 && (
          <button onClick={() => void runExtract()} disabled={locked} data-testid="button-extract"
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3.5 font-medium text-primary-foreground transition hover:brightness-105 active:scale-[0.98] disabled:opacity-50">
            {busyLabel ? <span className="breathe h-2 w-2 rounded-full bg-primary-foreground" /> : <ScanText className="h-4 w-4" />}
            {busyLabel ? "Reading the pages..." : `Read ${Math.min(photos.length, MAX_PER_EXTRACT)} ${photos.length === 1 ? "photo" : "photos"}${dirty ? " (saves edits first)" : ""}`}
          </button>
        )}
        {processing && photos.length === 0 && (
          <p className="mt-4 flex items-center gap-2 text-sm text-primary" data-testid="status-extraction">
            <span className="breathe h-2 w-2 rounded-full bg-primary" /> Reading photos on the server. You can wait here; it will update.
          </p>
        )}
        {capture.extractionStatus === "failed" && !notice && (
          <p className="mt-4 flex gap-2 text-sm text-destructive" data-testid="status-extraction">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {capture.error ?? "The last batch could not be read."} {photos.length ? "Retry above." : "Choose the photos again to retry."}
          </p>
        )}
      </section>

      {notice && (
        <div className={`fade-in mt-4 flex gap-2 rounded-xl px-4 py-3 text-sm ${notice.tone === "error" ? "bg-destructive/10 text-destructive" : "bg-primary/10 text-primary"}`} data-testid="status-error">
          {notice.tone === "error" ? <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> : <RotateCcw className="mt-0.5 h-4 w-4 shrink-0" />} {notice.text}
        </div>
      )}

      <section className="mt-10">
        <h2 className="font-display text-xl">Extracted text</h2>
        {pages.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-dashed border-border px-5 py-10 text-center" data-testid="status-no-pages">
            <ScanText className="mx-auto h-5 w-5 text-muted-foreground" />
            <p className="mt-3 text-sm text-muted-foreground">No pages yet. Photograph the pages you are about to read, flat and well lit.</p>
          </div>
        ) : (
          <>
            <p className="mb-4 mt-1 text-sm text-muted-foreground">Check each page against the book. Fix anything misread before you confirm.</p>
            <PageEditor pages={pages} disabled={locked}
              onChange={(pid, text) => edit((ps) => ps.map((p) => (p.id === pid ? { ...p, text } : p)))}
              onMove={(i, d) => edit((ps) => moveItem(ps, i, d))}
              onRemove={(pid) => edit((ps) => ps.filter((p) => p.id !== pid))} />
          </>
        )}
      </section>

      <div className="sticky bottom-0 -mx-5 mt-10 border-t border-border bg-background/90 px-5 py-4 backdrop-blur">
        <p className={`mb-3 font-mono text-[11px] ${totalChars > MAX_TOTAL_CHARS ? "text-destructive" : "text-muted-foreground"}`} data-testid="text-char-count">
          {totalChars.toLocaleString()} / {MAX_TOTAL_CHARS.toLocaleString()} chars{hint}
        </p>
        <div className="flex gap-3">
          <button onClick={() => void save()} disabled={!dirty || locked} data-testid="button-save-draft"
            className="flex items-center gap-2 rounded-full border border-border px-5 py-3 text-sm transition hover:border-primary/50 hover:text-primary active:scale-95 disabled:opacity-40">
            <Save className="h-4 w-4" /> {phase === "saving" ? "Saving..." : dirty ? "Save draft" : "Saved"}
          </button>
          <button onClick={() => void runConfirm()} disabled={!canConfirm} data-testid="button-confirm"
            className="flex flex-1 items-center justify-center gap-2 rounded-full bg-primary px-5 py-3 text-sm font-medium text-primary-foreground transition hover:brightness-105 active:scale-95 disabled:opacity-40">
            <BookOpen className="h-4 w-4" /> {phase === "confirming" ? "Confirming..." : "Get context"}
          </button>
        </div>
      </div>
      <CaptureDisclosure className="mt-6" />

      <LeaveDialog open={guard.pending !== null} dirty={dirty} queued={photos.length} saving={phase === "saving"}
        onStay={guard.stay}
        onSaveLeave={async () => { if (await save()) guard.proceed(); else guard.stay(); }}
        onDiscard={() => { latest.current.discard = true; clearRecovery(id); queue.clear(); guard.proceed(); }} />
    </div>
  );
}
