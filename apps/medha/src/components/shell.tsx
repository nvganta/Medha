import type { ReactNode } from "react";
import { Link } from "wouter";

export function Wordmark() {
  return (
    <Link href="/" className="group inline-flex items-baseline gap-2" data-testid="link-home">
      <span className="font-display text-xl tracking-tight text-foreground">Medha</span>
      <span className="h-1.5 w-1.5 rounded-full bg-primary transition-transform duration-300 group-hover:scale-150" />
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
      <p className="font-display text-2xl">The page slipped.</p>
      <p className="mt-2 text-sm text-muted-foreground">{message}</p>
      <button onClick={onRetry} data-testid="button-retry"
        className="mt-6 rounded-full border border-primary/50 px-5 py-2 text-sm text-primary transition hover:bg-primary hover:text-primary-foreground active:scale-95">
        Try again
      </button>
    </div>
  );
}
