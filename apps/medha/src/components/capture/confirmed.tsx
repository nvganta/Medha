import { Link } from "wouter";
import type { PageCapture } from "@workspace/api-client-react";
import { BookOpen } from "lucide-react";
import { formatSessionDate } from "@/lib/format";

export function ConfirmedCapture({ capture }: { capture: PageCapture }) {
  return (
    <div data-testid="section-confirmed">
      <header className="rise mt-10">
        <p className="text-[11px] uppercase tracking-[0.25em] text-primary">{capture.bookTitle}</p>
        <h1 className="font-display mt-2 text-3xl leading-tight" data-testid="text-capture-title">{capture.title || "Untitled reading"}</h1>
        <p className="mt-2 font-mono text-xs text-muted-foreground" data-testid="status-capture">
          One reading · {capture.pages.length} {capture.pages.length === 1 ? "photo" : "photos"} · {formatSessionDate(capture.updatedAt)}
        </p>
      </header>
      {capture.sessionId && (
        <Link href={`/sessions/${capture.sessionId}`} data-testid="link-capture-session"
          className="rise mt-6 flex items-center justify-between rounded-2xl bg-primary px-5 py-4 text-primary-foreground transition hover:brightness-105 active:scale-[0.98]" style={{ animationDelay: "80ms" }}>
          <span className="font-display text-lg">{capture.readingStatus === "read" ? "Open your explanation" : capture.readingStatus === "reading" ? "Continue reading" : "Open reading context"}</span><BookOpen className="h-5 w-5" />
        </Link>
      )}
      <p className="mt-6 text-sm text-muted-foreground">This is the text Medha read from your photos, taken together as one reading.</p>
      <div className="rise mt-6 whitespace-pre-wrap border-l border-primary/30 pl-4 font-serif text-[16px] leading-relaxed text-foreground/90" style={{ animationDelay: "120ms" }} data-testid="text-confirmed-reading">
        {capture.pages.map((p) => p.text.trim()).join("\n\n")}
      </div>
    </div>
  );
}
