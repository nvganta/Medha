import type { ReactNode } from "react";
import { Link } from "wouter";

export function Wordmark() {
  return (
    <Link href="/" className="group inline-flex items-baseline gap-2" data-testid="link-home">
      <span className="font-display text-xl text-foreground">Medha</span>
      <svg viewBox="0 0 30 16" className="h-3.5 w-7" aria-hidden>
        <path d="M2 12 C 8 -2, 14 20, 28 4" fill="none" stroke="var(--route)" strokeWidth="3" strokeLinecap="round" />
      </svg>
    </Link>
  );
}

export function Shell({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="min-h-[100dvh]">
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
