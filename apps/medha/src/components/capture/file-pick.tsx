import { useRef } from "react";
import { ACCEPT_ATTR } from "@/lib/photos";

type Props = { label: string; icon: React.ReactNode; testid: string; camera?: boolean; disabled: boolean; onFiles: (f: FileList | null) => void };

export function FilePick({ label, icon, testid, camera, disabled, onFiles }: Props) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" disabled={disabled} onClick={() => ref.current?.click()} data-testid={`button-${testid.replace("input-", "")}`}
        className="flex flex-col items-center gap-1.5 rounded-xl border border-dashed border-primary/40 bg-primary/5 px-3 py-5 text-sm text-primary transition hover:bg-primary/10 active:scale-[0.97] disabled:opacity-40">
        {icon}{label}
      </button>
      <input ref={ref} type="file" accept={ACCEPT_ATTR} className="hidden" data-testid={testid}
        multiple={!camera} {...(camera ? { capture: "environment" as const } : {})}
        onChange={(e) => { onFiles(e.target.files); e.target.value = ""; }} />
    </>
  );
}
