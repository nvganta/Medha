import { useEffect, useMemo, useState } from "react";
import { Check, Download, Link2, Share2 } from "lucide-react";
import { renderCard, cardShareUrl, type CardData } from "@/lib/card-image";

type Props = { card: CardData; note?: React.ReactNode; shareText?: string; /** Hide the answers: used as the recall cue. */ blind?: boolean };

/** The reading arc for one session, with share, save and copy-link actions. */
export function ReadingCard({ card, note, shareText, blind }: Props) {
  const [blob, setBlob] = useState<Blob | null>(null);
  const [failed, setFailed] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);
  const key = `${card.sessionId}|${card.hasCover}|${card.takeaway}|${card.lockedIn.join("^")}|${card.missedCount}|${blind ? 1 : 0}`;

  useEffect(() => {
    let live = true;
    setFailed(false);
    renderCard(card, { blind }).then((b) => { if (live) setBlob(b); }).catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const url = useMemo(() => (blob ? URL.createObjectURL(blob) : null), [blob]);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(null), 2200);
    return () => clearTimeout(t);
  }, [flash]);

  const file = useMemo(() => blob && new File([blob], `medha-${card.sessionId}.png`, { type: "image/png" }), [blob, card.sessionId]);
  const link = cardShareUrl(card.sessionId);
  const canShareFile = !!file && typeof navigator.canShare === "function" && navigator.canShare({ files: [file] });
  const canShare = canShareFile || typeof navigator.share === "function";

  const share = async () => {
    const text = shareText ?? `“${card.takeaway}” — from ${card.bookTitle}`;
    try {
      if (canShareFile && file) await navigator.share({ files: [file], title: "My Medha card", text: `${text}\n${link}` });
      else await navigator.share({ title: "My Medha card", text, url: link });
    } catch (error) {
      if ((error as Error).name !== "AbortError") setFlash("Sharing did not open. Save the image or copy the link instead.");
    }
  };
  const save = () => {
    if (!url) return;
    const a = document.createElement("a");
    a.href = url; a.download = `medha-${card.sessionId}.png`; a.click();
    setFlash("Card saved.");
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(link); setFlash("Link copied."); }
    catch { setFlash(link); }
  };

  const action = "inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 text-sm transition active:scale-95 disabled:opacity-40";
  return (
    <div data-testid="reading-card">
      <div className="relative mx-auto aspect-[4/5] w-full max-w-sm overflow-hidden rounded-lg border border-foreground/15 bg-card shadow-[0_18px_40px_-22px_rgba(23,35,29,.55)]">
        {url
          ? <img src={url} alt={blind ? `Reading map for ${card.chapterTitle} with ${card.lockedIn.length} stops, labels hidden.` : `Reading map for ${card.bookTitle}, ${card.chapterTitle}. Locked in: ${card.lockedIn.join("; ") || "nothing yet"}. ${card.takeaway}`} className="fade-in h-full w-full object-cover" data-testid="img-card" />
          : <div className="skeleton h-full w-full" style={{ borderRadius: 0 }} />}
      </div>
      {failed && <p className="mt-3 text-center text-sm text-destructive">The card could not be drawn in this browser.</p>}
      {note}
      {!blind && <div className="mt-5 flex flex-wrap justify-center gap-2">
        {canShare && (
          <button onClick={() => void share()} disabled={!blob} data-testid="button-share-card" className={`${action} bg-primary font-medium text-primary-foreground hover:brightness-105`}>
            <Share2 className="h-4 w-4" /> Share
          </button>
        )}
        <button onClick={save} disabled={!blob} data-testid="button-save-card" className={`${action} ${canShare ? "border border-border text-foreground hover:border-primary/60" : "bg-primary font-medium text-primary-foreground hover:brightness-105"}`}>
          <Download className="h-4 w-4" /> Save image
        </button>
        <button onClick={() => void copy()} data-testid="button-copy-card-link" className={`${action} border border-border text-foreground hover:border-primary/60`}>
          <Link2 className="h-4 w-4" /> Copy link
        </button>
      </div>}
      <p className="mt-3 min-h-5 break-all text-center text-xs text-muted-foreground" role="status" aria-live="polite" data-testid="status-card-flash">
        {flash && <><Check className="mr-1 inline h-3 w-3 text-primary" />{flash}</>}
      </p>
    </div>
  );
}
