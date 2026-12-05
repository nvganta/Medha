import type { ReactNode } from "react";
import { Link } from "wouter";

/** Medha's mark: an open book under a magnifying glass. */
export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2.5 6.2C5.6 4.7 8.8 4.7 12 6.2c3.2-1.5 6.4-1.5 9.5 0V18c-3.1-1.5-6.3-1.5-9.5 0-3.2-1.5-6.4-1.5-9.5 0Z" stroke="currentColor" strokeWidth="1.7" />
      <path d="M12 6.2V18" stroke="currentColor" strokeWidth="1.7" />
      <circle cx="15.2" cy="12.6" r="4.3" fill="hsl(var(--background))" stroke="var(--route)" strokeWidth="2.2" />
      <path d="M18.4 15.9 21.8 19.4" stroke="var(--route)" strokeWidth="2.6" />
    </svg>
  );
}

export function Wordmark() {
  return (
    <Link href="/" className="inline-flex items-center gap-2 text-foreground" data-testid="link-home">
      <Logo className="h-7 w-7" />
      <span className="font-display text-xl">Medha</span>
    </Link>
  );
}

export function Shell({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="min-h-[1dvh]">
      <header className="mx-auto flex max-w-2xl items-center justify-between px-5 pt-6 pb-2">
        <Wordmark />
        {right}
      </header>
      <main className="mx-auto max-w-2xl px-5 pb-24">{children}</main>
    </div>
  );
}

export function ErrorPanel({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="rise mt-16 rounded-2xl border border-border bg-card/60 p-8 text-center" data-testid="status-error">
      <p className="font-display text-2xl">That did not load.</p>
      <p className="mt-2 text-sm text-muted-foreground">{message}</p>
      <button onClick={onRetry} data-testid="button-retry"
        className="mt-6 rounded-full border border-primary/50 px-5 py-2 text-sm text-primary transition hover:bg-primary hover:text-primary-foreground active:scale-95">
        Try again
      </button>
    </div>
  );
}
