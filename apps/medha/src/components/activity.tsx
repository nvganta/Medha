import { useState } from "react";
import { Link } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { useGetActivity, useSetGoal, type Activity, type ShareCard, type Badge } from "@workspace/api-client-react";
import {
  BookCheck, CalendarCheck, CircleCheck, Files, FileText, Flame, Footprints, Layers, Library, Lightbulb, RotateCcw, Sparkles, Trophy, type LucideIcon,
} from "lucide-react";
import { BookCover } from "@/components/book-cover";
import { progressStats, sessionLabel } from "@/lib/card-image";
import { formatDuration, formatSessionDate } from "@/lib/format";

export const ACTIVITY_KEY = ["/api/activity"];
const tz = new Date().getTimezoneOffset();
/** Streak, week, records and badges, in the reader's own time zone. */
export function useActivity() {
  return useGetActivity({ tz }, { query: { queryKey: [...ACTIVITY_KEY, { tz }], staleTime: 15_000 } });
}

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/** Seven days, Monday first. A filled day had a session read and explained. */
export function WeekStrip({ week }: { week: Activity["week"] }) {
  return (
    <ol className="flex justify-between gap-1" aria-label="This week" data-testid="week-strip">
      {week.days.map((done, i) => (
        <li key={i} className="flex flex-col items-center gap-1.5" aria-label={`${DAYS[i]}: ${done ? "session done" : i > week.today ? "still to come" : "no session"}`}>
          <span className={`flex h-7 w-7 items-center justify-center rounded-full border-2 ${done ? "border-[var(--route)] bg-[var(--route)]" : i === week.today ? "border-foreground" : "border-border"}`}>
            {done && <span className="h-2 w-2 rounded-full bg-background" />}
          </span>
          <span className={`text-xs ${i === week.today ? "font-semibold text-foreground" : "text-muted-foreground"}`} aria-hidden>{DAYS[i][0]}</span>
        </li>
      ))}
    </ol>
  );
}

/** The weekly goal as a ring that fills, with a way to change it. */
export function GoalRing({ week }: { week: Activity["week"] }) {
  const qc = useQueryClient();
  const save = useSetGoal();
  const [editing, setEditing] = useState(false);
  const [unit, setUnit] = useState(week.goal.unit);
  const [target, setTarget] = useState(String(week.goal.target));
  const done = week.goal.unit === "sessions" ? week.sessions : week.pages;
  const fraction = Math.min(1, done / week.goal.target);
  const r = 26, c = 2 * Math.PI * r;
  const submit = () => {
    const n = Number(target);
    if (!Number.isInteger(n) || n < 1) return;
    save.mutate({ data: { unit, target: n } }, { onSuccess: () => { setEditing(false); qc.invalidateQueries({ queryKey: ACTIVITY_KEY }); } });
  };
  return (
    <div data-testid="goal">
      <div className="flex items-center gap-4">
        <svg viewBox="0 0 64 64" className="h-16 w-16 shrink-0 -rotate-90" role="img" aria-label={`${done} of ${week.goal.target} ${week.goal.unit} this week`}>
          <circle cx="32" cy="32" r={r} fill="none" stroke="hsl(var(--border))" strokeWidth="7" />
          <circle cx="32" cy="32" r={r} fill="none" stroke="var(--route)" strokeWidth="7" strokeLinecap="round" strokeDasharray={`${c * fraction} ${c}`} />
        </svg>
        <div className="min-w-0">
          <p className="font-display text-2xl tabular-nums leading-none">{done}<span className="text-base font-medium text-muted-foreground"> of {week.goal.target}</span></p>
          <p className="mt-1 text-sm text-muted-foreground">{week.goal.unit} this week{fraction >= 1 ? ", goal met" : ""}</p>
        </div>
      </div>
      {editing ? (
        <form className="mt-3 flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); submit(); }}>
          <label className="sr-only" htmlFor="goal-target">Weekly target</label>
          <input id="goal-target" inputMode="numeric" value={target} onChange={(e) => setTarget(e.target.value.replace(/\D/g, "").slice(0, 4))} data-testid="input-goal-target"
            className="w-16 rounded-lg border border-input bg-card px-2.5 py-2 tabular-nums outline-none focus:border-primary" />
          <label className="sr-only" htmlFor="goal-unit">Count</label>
          <select id="goal-unit" value={unit} onChange={(e) => setUnit(e.target.value as typeof unit)} data-testid="select-goal-unit" className="rounded-lg border border-input bg-card px-2 py-2">
            <option value="sessions">sessions</option><option value="pages">pages</option>
          </select>
          <button type="submit" disabled={save.isPending} className="min-h-10 rounded-full bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-50" data-testid="button-save-goal">Save</button>
          <button type="button" onClick={() => setEditing(false)} className="min-h-10 px-2 text-sm text-muted-foreground">Cancel</button>
          {save.isError && <p className="w-full text-sm text-destructive">The goal could not be saved. Try again.</p>}
        </form>
      ) : (
        <button onClick={() => { setUnit(week.goal.unit); setTarget(String(week.goal.target)); setEditing(true); }} data-testid="button-edit-goal"
          className="mt-1 min-h-10 text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground">Change weekly goal</button>
      )}
    </div>
  );
}

export function StreakLine({ streak }: { streak: Activity["streak"] }) {
  return (
    <div className="flex items-center gap-3" data-testid="streak">
      <Flame className={`h-9 w-9 shrink-0 ${streak.current > 0 ? "fill-[var(--route)] text-[var(--route)]" : "text-muted-foreground/50"}`} strokeWidth={1.5} aria-hidden />
      <div>
        <p className="font-display text-3xl tabular-nums leading-none">{streak.current}<span className="text-base font-medium text-muted-foreground"> day streak</span></p>
        <p className="mt-1 text-sm text-muted-foreground">
          {streak.current === 0 ? "Read and explain something today to start one."
            : streak.activeToday ? "Done for today." : "Do a session today to keep it going."}
        </p>
      </div>
    </div>
  );
}

const ICONS: Record<string, LucideIcon> = {
  first: Footprints, streak3: Flame, streak7: CalendarCheck, sessions5: Layers, sessions10: Library, ideas10: Lightbulb,
  ideas25: Sparkles, pages50: FileText, pages100: Files, clean: CircleCheck, recall: RotateCcw, book: BookCheck,
};

export function BadgeGrid({ badges }: { badges: Badge[] }) {
  const earned = badges.filter((b) => b.earnedAt).length;
  const [open, setOpen] = useState<string | null>(null);
  const shown = badges.find((b) => b.id === open);
  return (
    <div data-testid="badges">
      <div className="flex items-baseline justify-between">
        <h2 className="font-display text-lg">Badges</h2>
        <p className="text-sm tabular-nums text-muted-foreground">{earned} of {badges.length}</p>
      </div>
      <ul className="mt-3 grid grid-cols-4 gap-2">
        {badges.map((badge) => {
          const Icon = ICONS[badge.id] ?? Trophy;
          const got = !!badge.earnedAt;
          return (
            <li key={badge.id}>
              <button type="button" onClick={() => setOpen(open === badge.id ? null : badge.id)} aria-pressed={open === badge.id}
                aria-label={`${badge.name}, ${got ? "earned" : "not earned yet"}`} data-testid={`badge-${badge.id}`}
                className={`flex aspect-square w-full items-center justify-center rounded-full border-2 transition active:scale-95 ${got ? "border-[var(--route)] bg-[var(--route)] text-white" : "border-dashed border-border text-muted-foreground/45"} ${open === badge.id ? "ring-2 ring-foreground ring-offset-2 ring-offset-background" : ""}`}>
                <Icon className="h-5 w-5" strokeWidth={1.75} />
              </button>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 min-h-10 text-sm text-muted-foreground" role="status">
        {shown ? <><span className="font-semibold text-foreground">{shown.name}.</span> {shown.earnedAt ? `Earned ${formatSessionDate(shown.earnedAt).split(" · ")[0]}.` : shown.how}</> : "Tap a badge to see how it is earned."}
      </p>
    </div>
  );
}

export function Records({ records }: { records: Activity["records"] }) {
  if (!records.length) return null;
  return (
    <div data-testid="records">
      <h2 className="font-display text-lg">Your records</h2>
      <dl className="mt-2 divide-y divide-foreground/10">
        {records.map((record) => {
          const row = <><dt className="text-sm text-muted-foreground">{record.label}</dt><dd className="font-display text-lg tabular-nums">{record.value}</dd></>;
          return record.sessionId
            ? <Link key={record.id} href={`/sessions/${record.sessionId}`} className="flex items-baseline justify-between gap-3 py-2 hover:underline">{row}</Link>
            : <div key={record.id} className="flex items-baseline justify-between gap-3 py-2">{row}</div>;
        })}
      </dl>
    </div>
  );
}

export function Totals({ totals }: { totals: Activity["totals"] }) {
  const items = [
    { value: String(totals.sessions), label: totals.sessions === 1 ? "session" : "sessions" },
    { value: String(totals.ideas), label: "ideas kept" },
    ...(totals.pages > 0 ? [{ value: String(totals.pages), label: "pages" }] : []),
    ...(totals.seconds >= 60 ? [{ value: formatDuration(totals.seconds), label: "reading" }] : []),
    ...(totals.booksFinished > 0 ? [{ value: String(totals.booksFinished), label: totals.booksFinished === 1 ? "book finished" : "books finished" }] : []),
  ];
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-3" data-testid="stats-totals">
      {items.map((item) => <div key={item.label}><dd className="font-display text-2xl tabular-nums leading-tight">{item.value}</dd><dt className="text-xs text-muted-foreground">{item.label}</dt></div>)}
    </dl>
  );
}

export function CurrentBook({ current }: { current: NonNullable<Activity["current"]> }) {
  const { reached, total, unit } = current.progress;
  const next = current.source === "personal" ? `/capture?book=${current.bookId}` : `/books/${current.bookId}`;
  return (
    <div data-testid="current-book">
      <h2 className="font-display text-lg">Carry on with</h2>
      <Link href={`/books/${current.bookId}`} className="mt-3 flex gap-3 hover:underline">
        <BookCover id={current.bookId} title={current.title} author={current.author} hasCover={current.hasCover} className="h-24 w-16 shrink-0 rounded shadow-[0_8px_18px_-10px_rgba(23,35,29,.6)]" />
        <span className="min-w-0">
          <span className="block text-[15px] font-semibold leading-tight">{current.title}</span>
          <span className="mt-0.5 block truncate text-sm text-muted-foreground">{current.author}</span>
          <span className="mt-2 block text-sm tabular-nums text-muted-foreground">
            {total ? `${Math.round((reached / total) * 100)}%, ${unit === "pages" ? `page ${reached} of ${total}` : `${reached} of ${total} chapters`}` : reached > 0 ? `${reached} pages read` : "Not started"}
          </span>
        </span>
      </Link>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted">
        <div className="h-full rounded-full bg-[var(--route)]" style={{ width: `${total ? Math.min(100, (reached / total) * 100) : 0}%` }} />
      </div>
      <Link href={next} data-testid="button-next-session"
        className="mt-4 inline-flex min-h-11 w-full items-center justify-center rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground transition hover:brightness-110 active:scale-[0.98]">
        {current.source === "personal" ? `Start session ${current.nextSession}` : "Read the next chapter"}
      </Link>
    </div>
  );
}

export function EarnedChips({ earned, className }: { earned: string[]; className?: string }) {
  if (!earned.length) return null;
  return (
    <ul className={`flex flex-wrap gap-2 ${className ?? ""}`} data-testid="earned">
      {earned.map((name) => (
        <li key={name} className="inline-flex items-center gap-1.5 rounded-full bg-[var(--route)] px-3 py-1 text-sm font-medium text-white">
          <Trophy className="h-3.5 w-3.5" strokeWidth={2} aria-hidden /> {name.replace(/^Record: /, "New record: ")}
        </li>
      ))}
    </ul>
  );
}

/** One finished, explained session, the way an activity shows in a feed. */
export function FeedCard({ card }: { card: ShareCard }) {
  const stats = [
    { value: String(card.lockedIn.length), label: card.lockedIn.length === 1 ? "idea kept" : "ideas kept" },
    ...progressStats(card.progress, card.progress.after, card.sessionCount, card.daysReading).slice(0, 2),
  ];
  return (
    <article className="overflow-hidden rounded-lg border border-foreground/15 bg-card" data-testid={`feed-${card.sessionId}`}>
      <Link href={`/sessions/${card.sessionId}`} className="group block">
        <header className="flex items-center gap-3 px-4 pt-4">
          <BookCover id={card.bookId} title={card.bookTitle} author={card.author} hasCover={card.hasCover} className="h-12 w-8 shrink-0 rounded-sm" />
          <div className="min-w-0">
            <p className="truncate text-[15px] font-semibold leading-tight">{card.bookTitle}</p>
            <p className="truncate text-sm text-muted-foreground">{sessionLabel(card)}, {formatSessionDate(card.date).split(" · ")[0]}</p>
          </div>
        </header>
        <h3 className="font-display px-4 pt-3 text-xl leading-snug group-hover:underline">{card.visualTitle ?? card.takeaway}</h3>
        {card.visualTitle && <p className="line-clamp-2 px-4 pt-1.5 font-serif text-[16px] leading-relaxed text-muted-foreground">{card.takeaway}</p>}
        {card.hasSketch && <img src={`${import.meta.env.BASE_URL}api/sessions/${card.sessionId}/card/image?after=1`} alt="" loading="lazy" className="mt-4 aspect-[3/2] w-full border-y border-foreground/10 bg-white object-cover" />}
        <dl className="flex gap-7 px-4 py-4">
          {stats.map((stat) => <div key={stat.label}><dd className="font-display text-xl tabular-nums leading-tight">{stat.value}</dd><dt className="text-xs text-muted-foreground">{stat.label}</dt></div>)}
        </dl>
      </Link>
      <EarnedChips earned={card.earned} className="px-4 pb-4" />
    </article>
  );
}
