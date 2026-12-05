import {
  AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter,
} from "@/components/ui/alert-dialog";

type Props = { open: boolean; dirty: boolean; queued: number; saving: boolean; onStay: () => void; onSaveLeave: () => void; onDiscard: () => void };

export function LeaveDialog({ open, dirty, queued, saving, onStay, onSaveLeave, onDiscard }: Props) {
  return (
    <AlertDialog open={open} onOpenChange={(o) => { if (!o) onStay(); }}>
      <AlertDialogContent className="border-border bg-popover" data-testid="dialog-leave">
        <AlertDialogHeader>
          <AlertDialogTitle className="font-display text-2xl font-normal">Leave this draft?</AlertDialogTitle>
          <AlertDialogDescription>
            {dirty && "You have edits that are not saved yet. "}
            {queued > 0 && `${queued} selected ${queued === 1 ? "photo has" : "photos have"} not been read and will be discarded, since photos are never stored.`}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="gap-2">
          <button onClick={onStay} data-testid="button-leave-stay" className="rounded-full border border-border px-5 py-2.5 text-sm hover:border-primary/50">Stay</button>
          <button onClick={onDiscard} disabled={saving} data-testid="button-leave-discard" className="rounded-full px-5 py-2.5 text-sm text-destructive hover:bg-destructive/10">
            {dirty ? "Leave without saving" : "Discard photos"}
          </button>
          {dirty && (
            <button onClick={onSaveLeave} disabled={saving} data-testid="button-leave-save" className="rounded-full bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground disabled:opacity-50">
              {saving ? "Saving..." : "Save and leave"}
            </button>
          )}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
