import type { ReactNode } from "react";
import { Link } from "wouter";
import { Camera, Home } from "lucide-react";
import { useActivity, StreakLine, WeekStrip, GoalRing, Totals, CurrentBook, Records, BadgeGrid } from "@/components/activity";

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

/** Who you are as a reader this week: streak, the week so far, goal and totals. Wide screens only. */
function LeftRail() {
  const { data } = useActivity();
  return (
    <div className="sticky top-6 space-y-7" data-testid="rail-you">
      <nav className="space-y-1" aria-label="Main">
        <Link href="/" className="flex min-h-11 items-center gap-3 rounded-lg px-3 text-[15px] font-medium hover:bg-muted"><Home className="h-4 w-4" /> Home</Link>
        <Link href="/capture" className="flex min-h-11 items-center gap-3 rounded-lg px-3 text-[15px] font-medium hover:bg-muted"><Camera className="h-4 w-4" /> Start a session</Link>
      </nav>
      {data ? <>
        <StreakLine streak={data.streak} />
        <WeekStrip week={data.week} />
        <GoalRing week={data.week} />
        <div className="border-t border-foreground/15 pt-5"><Totals totals={data.totals} /></div>
      </> : <div className="space-y-3"><div className="skeleton h-12" /><div className="skeleton h-10" /><div className="skeleton h-16" /></div>}
    </div>
  );
}

/** What to do next and what you have earned. Wide screens only. */
function RightRail() {
  const { data } = useActivity();
  if (!data) return <div className="sticky top-6 space-y-3"><div className="skeleton h-32" /><div className="skeleton h-40" /></div>;
  return (
    <div className="sticky top-6 space-y-8" data-testid="rail-next">
      {data.current && <CurrentBook current={data.current} />}
      <Records records={data.records} />
      <BadgeGrid badges={data.badges} />
    </div>
  );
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
