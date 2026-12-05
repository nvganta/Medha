import { Star } from "lucide-react";

/** Five stars. With `onRate` they are buttons; tapping the current rating clears it. */
export function Stars({ value, onRate, busy, size = "h-6 w-6" }: { value: number | null; onRate?: (rating: number | null) => void; busy?: boolean; size?: string }) {
  if (!onRate) {
    return (
      <span className="inline-flex gap-1" role="img" aria-label={value ? `Rated ${value} out of 5` : "Not rated"} data-testid="stars">
        {[1, 2, 3, 4, 5].map((n) => <Star key={n} className={`${size} ${value && n <= value ? "fill-[var(--route)] text-[var(--route)]" : "text-muted-foreground/50"}`} strokeWidth={1.75} />)}
      </span>
    );
  }
  return (
    <span className="-ml-1.5 inline-flex" role="radiogroup" aria-label="Your rating" data-testid="stars-input">
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={`${n} ${n === 1 ? "star" : "stars"}`} disabled={busy}
          onClick={() => onRate(value === n ? null : n)} data-testid={`button-rate-${n}`}
          className="flex h-11 w-9 items-center justify-center rounded-full transition hover:scale-110 active:scale-95 disabled:opacity-60">
          <Star className={`${size} ${value && n <= value ? "fill-[var(--route)] text-[var(--route)]" : "text-muted-foreground/60"}`} strokeWidth={1.75} />
        </button>
      ))}
    </span>
  );
}
