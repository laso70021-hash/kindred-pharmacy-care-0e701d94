import { useState } from "react";
import { Trash2 } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { deleteRecordedExpense } from "@/lib/expense.functions";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useOnline } from "@/hooks/useOnline";
export function ExpenseDeleteAction({
  expense,
  onDeleted,
}: {
  expense: { id: string; category: string; amount: number; description?: string | undefined };
  onDeleted: () => void;
}) {
  const remove = useServerFn(deleteRecordedExpense),
    online = useOnline();
  const [open, setOpen] = useState(false),
    [confirmation, setConfirmation] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <>
      <Button
        size="icon"
        variant="ghost"
        aria-label={`Delete expense ${expense.description || expense.category}`}
        disabled={!online || busy}
        onClick={() => {
          setConfirmation("");
          setOpen(true);
        }}
      >
        <Trash2 className="size-4 text-rose-600" />
      </Button>
      <Dialog
        open={open}
        onOpenChange={(value) => {
          if (!busy) setOpen(value);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete recorded expense?</DialogTitle>
          </DialogHeader>
          <p>
            {expense.category} · TZS {expense.amount.toLocaleString()} · {expense.description}
          </p>
          <p>
            This removes the expense from financial totals. The deletion is recorded in the audit
            log.
          </p>
          <label>
            Type DELETE to confirm
            <input
              aria-label="Expense deletion confirmation"
              autoComplete="off"
              className="mt-1 w-full rounded border p-2"
              value={confirmation}
              disabled={busy}
              onChange={(e) => setConfirmation(e.target.value)}
            />
          </label>
          <div className="flex justify-end gap-2">
            <Button variant="outline" disabled={busy} onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={busy || confirmation !== "DELETE"}
              onClick={async () => {
                setBusy(true);
                try {
                  await remove({ data: { id: expense.id, confirmation } });
                  toast.success("Expense deleted");
                  setOpen(false);
                  onDeleted();
                } catch (error) {
                  toast.error(error instanceof Error ? error.message : "Expense was not deleted");
                } finally {
                  setBusy(false);
                }
              }}
            >
              {busy ? "Deleting…" : "Delete expense"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
