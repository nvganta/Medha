import { useEffect } from "react";
import { Link } from "wouter";
import { ArrowLeft } from "lucide-react";
import { Shell, ErrorPanel } from "@/components/shell";
import { useActivity, StreakLine, WeekStrip, GoalRing, Records, FeedCard } from "@/components/activity";

/** Everything about how reading is going, kept off the home page so home stays calm. */
export default function ProgressPage() {
  const { data, isLoading, isError, refetch } = useActivity();
  useEffect(() => { document.title = "Sessions and progress · Medha"; }, []);
  const back = <Link href="/" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground" data-testid="link-back-shelf"><ArrowLeft className="h-4 w-4" /> Your books</Link>;
  if (isLoading) return <Shell right={back}><div className="mt-10 space-y-4"><div className="skeleton h-16" /><div className="skeleton h-40" /></div></Shell>;
  if (isError || !data) return <Shell right={back}><ErrorPanel message="Your sessions could not be loaded." onRetry={() => refetch()} /></Shell>;
  return (
    <Shell right={back}>
      <h1 className="font-display mt-8 text-3xl">Sessions and progress</h1>
      {data.totals.sessions === 0 ? (
        <p className="mt-4 max-w-sm text-[15px] text-muted-foreground" data-testid="status-no-sessions">Nothing here yet. Read something and explain it back, and it shows up here.</p>
      ) : (
        <>
          <section className="mt-6 space-y-5 rounded-lg border border-foreground/15 bg-card p-5" data-testid="section-week">
            <StreakLine streak={data.streak} />
            <WeekStrip week={data.week} />
            <GoalRing week={data.week} />
          </section>
          <section className="mt-8"><Records records={data.records} /></section>
          <section className="mt-10" data-testid="feed">
            <h2 className="font-display text-2xl">Your sessions</h2>
            <div className="mt-4 space-y-5">{data.feed.map((card) => <FeedCard key={card.sessionId} card={card} />)}</div>
          </section>
        </>
      )}
    </Shell>
  );
}
