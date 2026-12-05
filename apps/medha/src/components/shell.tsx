import type { ReactNode } from "react";
import { Link } from "wouter";
import { Camera, Home, ListChecks } from "lucide-react";
import { useActivity, StreakLine, WeekStrip, CurrentBook } from "@/components/activity";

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
