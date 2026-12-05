import { AlertTriangle, ArrowDown, ArrowUp, Trash2 } from "lucide-react";

export type EditablePage = { id: string; name: string; text: string; warning: string | null };

type Props = {
  pages: EditablePage[];
  disabled: boolean;
  onChange: (id: string, text: string) => void;
  onMove: (i: number, dir: -1 | 1) => void;
  onRemove: (id: string) => void;
};

export function PageEditor({ pages, disabled, onChange, onMove, onRemove }: Props) {
  return (
    <ol className="space-y-5" data-testid="list-pages">
      {pages.map((p, i) => {
        const empty = p.text.trim().length === 0;
        return (
          <li key={p.id} className="rise rounded-2xl border border-border bg-card/50 p-4" style={{ animationDelay: `${Math.min(i, 8) * 40}ms` }} data-testid={`editor-page-${i}`}>
            <div className="flex items-center gap-3">
              <span className="font-display text-2xl text-primary">{String(i + 1).padStart(2, "0")}</span>
              <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-muted-foreground" title={p.name}>{p.name}</span>
              <button type="button" aria-label="Move page earlier" disabled={disabled || i === 0} onClick={() => onMove(i, -1)} data-testid={`button-page-up-${i}`}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-border transition hover:border-primary/60 hover:text-primary disabled:opacity-30"><ArrowUp className="h-3.5 w-3.5" /></button>
              <button type="button" aria-label="Move page later" disabled={disabled || i === pages.length - 1} onClick={() => onMove(i, 1)} data-testid={`button-page-down-${i}`}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-border transition hover:border-primary/60 hover:text-primary disabled:opacity-30"><ArrowDown className="h-3.5 w-3.5" /></button>
              <button type="button" aria-label="Remove page" disabled={disabled} onClick={() => onRemove(p.id)} data-testid={`button-page-remove-${i}`}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-border transition hover:border-destructive/60 hover:text-destructive disabled:opacity-30"><Trash2 className="h-3.5 w-3.5" /></button>
            </div>
            {p.warning && (
              <p className="mt-3 flex gap-2 rounded-lg bg-primary/10 px-3 py-2 text-xs text-primary" data-testid={`text-page-warning-${i}`}>
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {p.warning} Correct the text below, or remove the page and retake it.
              </p>
            )}
            <textarea value={p.text} aria-label={`Page ${i + 1} extracted text`} disabled={disabled} onChange={(e) => onChange(p.id, e.target.value)} maxLength={20000}
              data-testid={`input-page-text-${i}`} placeholder="No text was read from this page. Type it in, or remove the page."
              className={`mt-3 min-h-[11rem] w-full resize-y rounded-xl border bg-background/60 px-4 py-3 font-serif text-[15px] leading-relaxed outline-none transition focus:border-primary/60 disabled:opacity-60 ${empty ? "border-destructive/50" : "border-border"}`} />
            <p className={`mt-1 text-right font-mono text-[10px] ${empty ? "text-destructive" : "text-muted-foreground"}`}>
              {empty ? "Empty pages cannot be confirmed" : `${p.text.length.toLocaleString()} chars`}
            </p>
          </li>
        );
      })}
    </ol>
  );
}
