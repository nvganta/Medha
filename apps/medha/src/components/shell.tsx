import type { ReactNode } from "react";
import { Link } from "wouter";
import { Camera, Home, ListChecks } from "lucide-react";
import { useActivity, StreakLine, WeekStrip, CurrentBook } from "@/components/activity";

/** Medha's mark: a book that speaks. An open book sitting on a speech tail, so the two read as one bubble. */
export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 8 64 56" className={className} aria-hidden fill="none">
      <path d="M11 41 9 62 31 43.5Z" fill="var(--logo-tail)" />
      <path d="M8 15C16 11 24 11 32 16c8-5 16-5 24-1v29c-8-4-16-4-24 1-8-5-16-5-24-1Z" fill="var(--logo-book)" />
      <path d="M32 16v29" stroke="hsl(var(--background))" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export function Wordmark() {
  return (
    <Link href="/" className="inline-flex items-center gap-2 text-foreground" data-testid="link-home">
      <Logo className="h-9 w-9" />
      <span className="font-display text-xl">Medha</span>
    </Link>
  );
}

/** Where to go, and one gentle line about your week. Wide screens only. */
function LeftRail() {
  const { data } = useActivity();
  return (
    <div className="sticky top-6 space-y-7" data-testid="rail-you">
      <nav className="space-y-1" aria-label="Main">
        <Link href="/" className="flex min-h-11 items-center gap-3 rounded-lg px-3 text-[15px] font-medium hover:bg-muted"><Home className="h-4 w-4" /> Your books</Link>
        <Link href="/capture" className="flex min-h-11 items-center gap-3 rounded-lg px-3 text-[15px] font-medium hover:bg-muted"><Camera className="h-4 w-4" /> Start a session</Link>
        <Link href="/progress" className="flex min-h-11 items-center gap-3 rounded-lg px-3 text-[15px] font-medium hover:bg-muted"><ListChecks className="h-4 w-4" /> Sessions and progress</Link>
      </nav>
      {data && data.totals.sessions > 0 && <>
        <StreakLine streak={data.streak} />
        <WeekStrip week={data.week} />
      </>}
    </div>
  );
}

/** The one next thing to do. Wide screens only. */
function RightRail() {
  const { data } = useActivity();
  if (!data?.current) return null;
  return <div className="sticky top-6" data-testid="rail-next"><CurrentBook current={data.current} /></div>;
}

/**
 * Page frame. On wide screens the reader's week sits on the left and what comes next on the right,
 * so the page is never a narrow strip in an empty window. `plain` is for pages other people open
 * from a shared link, which should not carry the owner's stats.
 */
export function Shell({ children, right, plain }: { children: ReactNode; right?: ReactNode; plain?: boolean }) {
  if (plain) {
    return (
      <div className="min-h-[100dvh]">
        <header className="mx-auto flex max-w-2xl items-center justify-between px-5 pt-6 pb-2"><Wordmark />{right}</header>
        <main className="mx-auto max-w-2xl px-5 pb-24">{children}</main>
      </div>
    );
  }
  return (
    <div className="min-h-[100dvh]">
      <header className="mx-auto flex max-w-2xl items-center justify-between px-5 pt-6 pb-2 lg:max-w-[76rem] lg:px-8"><Wordmark />{right}</header>
      <div className="lg:mx-auto lg:grid lg:max-w-[76rem] lg:grid-cols-[15rem_minmax(0,1fr)_17rem] lg:gap-12 lg:px-8 lg:pt-6">
        <aside className="hidden lg:block" aria-label="Your week"><LeftRail /></aside>
        <main className="mx-auto w-full max-w-2xl px-5 pb-24 lg:px-0">{children}</main>
        <aside className="hidden lg:block" aria-label="Next and earned"><RightRail /></aside>
      </div>
    </div>
  );
}

export function ErrorPanel({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="mt-16 rounded-2xl border border-border bg-card/60 p-8 text-center" data-testid="status-error">
      <p className="font-display text-2xl">That did not load.</p>
      <p className="mt-2 text-sm text-muted-foreground">{message}</p>
      <button onClick={onRetry} data-testid="button-retry"
        className="mt-6 rounded-full border border-primary/50 px-5 py-2 text-sm text-primary transition hover:bg-primary hover:text-primary-foreground active:scale-95">
        Try again
      </button>
    </div>
  );
}
