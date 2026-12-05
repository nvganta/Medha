import { Link } from "wouter";
import type { PageCapture } from "@workspace/api-client-react";
import { ArrowUpRight } from "lucide-react";
import { formatSessionDate } from "@/lib/format";

export function captureLabel(c: PageCapture) {
  if (c.status === "confirmed") {
    if (c.readingStatus === "prepared") return "Before reading";
    if (c.readingStatus === "reading") return "Reading";
    if (c.readingStatus === "read") return "Read";
    return "Confirmed";
  }
  if (c.extractionStatus === "processing") return "Reading photos";
  if (c.extractionStatus === "failed") return "Needs a retry";
  return c.pages.length === 0 ? "No pages yet" : "Draft";
}

export function CaptureList({ captures, testid, showBook = true }: { captures: PageCapture[]; testid: string; showBook?: boolean }) {
  return (
    <ul className="mt-4 space-y-2" data-testid={testid}>
      {captures.map((c, i) => (
        <li key={c.id} className="rise" style={{ animationDelay: `${Math.min(i, 8) * 50}ms` }}>
          <Link href={c.status === "confirmed" && c.sessionId ? `/sessions/${c.sessionId}` : `/captures/${c.id}`} data-testid={`link-capture-${c.id}`}
            className="group flex items-center gap-4 rounded-xl border border-border bg-card/50 px-4 py-3 transition hover:border-primary/40 hover:bg-card">
            <span className="flex h-10 w-8 shrink-0 items-end justify-center rounded-sm border border-primary/30 bg-primary/5 pb-1 font-mono text-[10px] text-primary">{c.pages.length}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px]">{c.title || "Untitled reading"}</span>
              <span className="block truncate font-mono text-[11px] text-muted-foreground">
                {showBook ? `${c.bookTitle} · ` : ""}{formatSessionDate(c.updatedAt)}
              </span>
            </span>
            <span className={`shrink-0 text-xs ${c.extractionStatus === "failed" ? "text-destructive" : c.status === "confirmed" && c.readingStatus === "read" ? "text-muted-foreground" : "text-primary"}`} data-testid={`status-capture-${c.id}`}>
              {captureLabel(c)}
            </span>
            <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground transition group-hover:text-primary" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
