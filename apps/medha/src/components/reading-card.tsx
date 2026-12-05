import { useEffect, useMemo, useState } from "react";
import { Check, Download, Link2, Share2 } from "lucide-react";
import { renderCard, renderBookCard, cardShareUrl, sessionLabel, progressStats, type CardData, type BookCardData } from "@/lib/card-image";

type FrameProps = {
  /** Draws the card. Runs again whenever `cacheKey` changes. */
  render: () => Promise<Blob>;
  cacheKey: string;
  alt: string;
  fileName: string;
  link: string;
  shareText: string;
  note?: React.ReactNode;
  hideActions?: boolean;
  testid: string;
};

/** A drawn card with share, save and copy-link actions. What is shown is exactly what is shared. */
function ShareFrame({ render, cacheKey, alt, fileName, link, shareText, note, hideActions, testid }: FrameProps) {
  const [blob, setBlob] = useState<Blob | null>(null);
  const [failed, setFailed] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    setFailed(false);
    render().then((b) => { if (live) setBlob(b); }).catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cacheKey]);

  const url = useMemo(() => (blob ? URL.createObjectURL(blob) : null), [blob]);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(null), 2200);
    return () => clearTimeout(t);
  }, [flash]);

  const file = useMemo(() => blob && new File([blob], fileName, { type: "image/png" }), [blob, fileName]);
  const canShareFile = !!file && typeof navigator.canShare === "function" && navigator.canShare({ files: [file] });
  const canShare = canShareFile || typeof navigator.share === "function";

  const share = async () => {
    try {
      if (canShareFile && file) await navigator.share({ files: [file], title: "From Medha", text: `${shareText}\n${link}` });
      else await navigator.share({ title: "From Medha", text: shareText, url: link });
    } catch (error) {
      if ((error as Error).name !== "AbortError") setFlash("Sharing did not open. Save the image or copy the link instead.");
    }
  };
  const save = () => {
    if (!url) return;
    const a = document.createElement("a");
    a.href = url; a.download = fileName; a.click();
    setFlash("Card saved.");
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(link); setFlash("Link copied."); }
    catch { setFlash(link); }
  };

  const action = "inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 text-sm transition active:scale-95 disabled:opacity-40";
  return (
    <div data-testid={testid}>
      <div className="relative mx-auto aspect-[4/5] w-full max-w-sm overflow-hidden rounded-lg border border-foreground/15 bg-card shadow-[0_18px_40px_-22px_rgba(23,35,29,.55)]">
        {url
          ? <img src={url} alt={alt} className="fade-in h-full w-full object-cover" data-testid="img-card" />
          : <div className="skeleton h-full w-full" style={{ borderRadius: 0 }} />}
      </div>
      {failed && <p className="mt-3 text-center text-sm text-destructive">The card could not be drawn in this browser.</p>}
      {note}
      {!hideActions && <div className="mt-5 flex flex-wrap justify-center gap-2">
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

/** The reading arc for one session. `blind` hides the answers: used as the recall cue. */
export function ReadingCard({ card, note, shareText, blind }: { card: CardData; note?: React.ReactNode; shareText?: string; blind?: boolean }) {
  return (
    <ShareFrame testid="reading-card" note={note} hideActions={blind}
      render={() => renderCard(card, { blind })}
      cacheKey={`${card.sessionId}|${card.hasCover}|${card.takeaway}|${card.lockedIn.join("^")}|${JSON.stringify(card.progress)}|${card.pageFrom}-${card.pageTo}|${(card.earned ?? []).join("^")}|${blind ? 1 : 0}`}
      alt={blind ? `Your progress through ${card.bookTitle} up to ${sessionLabel(card)}, with what stuck hidden.` : `Progress through ${card.bookTitle}: ${sessionLabel(card)}, ${progressStats(card.progress, card.progress.after, card.sessionCount, card.daysReading).map((s) => `${s.value} ${s.label}`).join(", ")}. ${card.takeaway} What stuck: ${card.lockedIn.join("; ") || "nothing yet"}.`}
      fileName={`medha-${card.sessionId}.png`} link={cardShareUrl(card.sessionId)}
      shareText={shareText ?? `“${card.takeaway}” — from ${card.bookTitle}`} />
  );
}

/** The whole book as one card: cover, route so far, days taken and rating. */
export function BookCard({ book }: { book: BookCardData }) {
  return (
    <ShareFrame testid="book-card"
      render={() => renderBookCard(book)}
      cacheKey={`${book.bookId}|${book.hasCover}|${book.rating}|${book.daysReading}|${JSON.stringify(book.progress)}|${book.title}`}
      alt={`Progress through ${book.title}${book.author ? ` by ${book.author}` : ""}: ${progressStats(book.progress, book.progress.reached, book.sessionCount, book.daysReading).map((s) => `${s.value} ${s.label}`).join(", ")}${book.rating ? `, rated ${book.rating} out of 5` : ""}.`}
      fileName={`medha-book-${book.bookId}.png`}
      link={`${window.location.origin}${import.meta.env.BASE_URL}books/${book.bookId}/card`}
      shareText={`How far I am through ${book.title}${book.rating ? `, ${book.rating}/5` : ""}`} />
  );
}
