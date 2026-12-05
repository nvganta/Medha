import { ShieldCheck } from "lucide-react";

export function CaptureDisclosure({ className = "" }: { className?: string }) {
  return (
    <div className={`flex gap-3 rounded-xl border border-border bg-card/40 px-4 py-3 text-[12.5px] leading-relaxed text-muted-foreground ${className}`} data-testid="text-disclosure">
      <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary/80" />
      <p>
        Photos are sent to OpenAI to read the text, and Medha does not keep the original photos. The extracted text you save is stored.
        There are no accounts: this is one shared workspace, not a private library.
      </p>
    </div>
  );
}
