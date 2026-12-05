import { ArrowDown, ArrowUp, X } from "lucide-react";
import type { PreparedPhoto } from "@/lib/photos";

type Props = {
  photos: PreparedPhoto[];
  disabled: boolean;
  onMove: (i: number, dir: -1 | 1) => void;
  onRemove: (id: string) => void;
  startNumber: number;
};

export function PhotoTray({ photos, disabled, onMove, onRemove, startNumber }: Props) {
  if (photos.length === 0) return null;
  return (
    <ol className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3" data-testid="list-selected-photos">
      {photos.map((p, i) => (
        <li key={p.id} className="rise group relative overflow-hidden rounded-xl border border-border bg-card" style={{ animationDelay: `${i * 50}ms` }} data-testid={`card-photo-${i}`}>
          <img src={p.dataUrl} alt={`Selected page ${startNumber + i}`} className="aspect-[3/4] w-full object-cover opacity-90" />
          <span className="absolute left-2 top-2 rounded-full bg-background/85 px-2 py-0.5 font-mono text-[11px] text-primary">p.{startNumber + i}</span>
          <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-background/95 to-transparent px-1.5 pb-1.5 pt-6">
            <div className="flex gap-1">
              <TrayBtn label="Move earlier" testid={`button-photo-up-${i}`} disabled={disabled || i === 0} onClick={() => onMove(i, -1)}><ArrowUp className="h-3.5 w-3.5" /></TrayBtn>
              <TrayBtn label="Move later" testid={`button-photo-down-${i}`} disabled={disabled || i === photos.length - 1} onClick={() => onMove(i, 1)}><ArrowDown className="h-3.5 w-3.5" /></TrayBtn>
            </div>
            <TrayBtn label="Remove photo" testid={`button-photo-remove-${i}`} disabled={disabled} onClick={() => onRemove(p.id)}><X className="h-3.5 w-3.5" /></TrayBtn>
          </div>
        </li>
      ))}
    </ol>
  );
}

function TrayBtn({ children, label, testid, disabled, onClick }: { children: React.ReactNode; label: string; testid: string; disabled: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} title={label} data-testid={testid} disabled={disabled} onClick={onClick}
      className="flex h-8 w-8 items-center justify-center rounded-full bg-background/80 text-foreground transition hover:text-primary active:scale-90 disabled:opacity-30">
      {children}
    </button>
  );
}
