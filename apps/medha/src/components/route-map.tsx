import { Link } from "wouter";
import { buildRoute, along, stopFractions, toPath } from "@/lib/route";

export type Stop = { key: string | number; label: string; done: boolean; href?: string; note?: string };

/** A book's reading route: every chapter or reading is a stop, travelled ones joined by the solid line. */
export function RouteMap({ seed, stops, className }: { seed: number; stops: Stop[]; className?: string }) {
  const W = 360, rowGap = 62, H = Math.max(220, stops.length * rowGap + 110);
  // Reads top to bottom: the first chapter or reading is at the top.
  const line = buildRoute(seed, W * 0.42, H, 34, Math.max(2, Math.round(stops.length / 2.2))).map(([x, y]) => [x, H - y] as [number, number]);
  const spots = stopFractions(stops.length).map((f) => along(line, f));
  const lastDone = stops.reduce((last, stop, i) => (stop.done ? i : last), -1);
  const reached = lastDone >= 0 ? spots[lastDone].index : 0;
  return (
    <div className={`relative ${className ?? ""}`} style={{ height: H }} data-testid="route-map">
      <svg viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 h-full w-full" aria-hidden preserveAspectRatio="xMinYMin meet">
        <path d={toPath(line)} fill="none" stroke="hsl(var(--border))" strokeWidth="7" strokeLinecap="round" />
        <path d={toPath(line)} fill="none" stroke="hsl(var(--muted-foreground))" strokeWidth="2" strokeLinecap="round" strokeDasharray="1 7" />
        {reached > 0 && <path d={toPath(line.slice(0, reached + 1))} fill="none" stroke="var(--route)" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />}
        <circle cx={line[0][0]} cy={line[0][1]} r="5" fill="hsl(var(--background))" stroke="hsl(var(--foreground))" strokeWidth="2.5" />
        {spots.map((spot, i) => (
          <circle key={stops[i].key} cx={spot.point[0]} cy={spot.point[1]} r={stops[i].done ? 8 : 6.5}
            fill={stops[i].done ? "var(--route)" : "hsl(var(--background))"}
            stroke={stops[i].done ? "hsl(var(--background))" : "hsl(var(--muted-foreground))"} strokeWidth={stops[i].done ? 3 : 2} />
        ))}
      </svg>
      <ol className="absolute inset-0">
        {spots.map((spot, i) => {
          const stop = stops[i];
          const body = (
            <>
              <span className={`block truncate text-[15px] leading-tight ${stop.done ? "font-semibold" : "text-muted-foreground"}`}>{stop.label}</span>
              {stop.note && <span className="block truncate text-xs text-muted-foreground">{stop.note}</span>}
            </>
          );
          return (
            <li key={stop.key} className="absolute right-0 -translate-y-1/2" style={{ top: `${(spot.point[1] / H) * 100}%`, left: "46%" }}>
              {stop.href
                ? <Link href={stop.href} className="-my-2 block rounded-md py-2 pr-1 underline-offset-4 hover:underline" data-testid={`link-stop-${stop.key}`}>{body}</Link>
                : <div className="py-2">{body}</div>}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** The small route drawn over a cover on the shelf. */
export function RouteTrace({ seed, stops, done, className }: { seed: number; stops: number; done: number; className?: string }) {
  const W = 200, H = 300;
  const line = buildRoute(seed, W, H, 34, 3);
  const count = Math.max(1, Math.min(stops, 8));
  const spots = stopFractions(count).map((f) => along(line, f));
  const reachedCount = Math.min(done, count);
  const reached = reachedCount > 0 ? (reachedCount >= count ? line.length - 1 : spots[reachedCount - 1].index) : 0;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={className} aria-hidden preserveAspectRatio="xMidYMid slice">
      <path d={toPath(line)} fill="none" stroke="rgba(238,240,232,.55)" strokeWidth="3" strokeLinecap="round" strokeDasharray="1 8" />
      {reached > 0 && <>
        <path d={toPath(line.slice(0, reached + 1))} fill="none" stroke="rgba(14,22,18,.5)" strokeWidth="11" strokeLinecap="round" strokeLinejoin="round" />
        <path d={toPath(line.slice(0, reached + 1))} fill="none" stroke="var(--route)" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
      </>}
      {spots.slice(0, reachedCount).map((spot, i) => <circle key={i} cx={spot.point[0]} cy={spot.point[1]} r="6.5" fill="#EEF0E8" stroke="var(--route)" strokeWidth="3" />)}
    </svg>
  );
}
