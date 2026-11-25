import { useState, type FormEvent } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Copy, KeyRound, Mail, Pencil, Trash2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  manageRecord,
  sendRecordEmail,
  setPharmacyOwnerTemporaryPassword,
} from "@/lib/management.functions";
import { pharmacyDeleteConfirmation, recordFields, type RecordKind } from "@/lib/management";

type DialogMode = "edit" | "delete" | "password" | null;

export function RecordActions({
  kind,
  record,
  onChanged,
}: {
  kind: RecordKind;
  record: { id: string; [key: string]: unknown };
  onChanged: () => void;
}) {
  const update = useServerFn(manageRecord);
  const email = useServerFn(sendRecordEmail);
  const setOwnerPassword = useServerFn(setPharmacyOwnerTemporaryPassword);
  const [mode, setMode] = useState<DialogMode>(null);
  const [busy, setBusy] = useState(false);
  const [values, setValues] = useState<Record<string, string>>({});
  const [temporaryPassword, setTemporaryPassword] = useState("");
  const [confirmTemporaryPassword, setConfirmTemporaryPassword] = useState("");
  const [passwordSet, setPasswordSet] = useState(false);
  const [deleteConfirmation, setDeleteConfirmation] = useState("");
  const name = String(record["name"] || record["full_name"] || "record");

  const run = async (action: () => Promise<unknown>, message: string) => {
    setBusy(true);
    try {
      await action();
      toast.success(message);
      setMode(null);
      onChanged();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Action failed");
    } finally {
      setBusy(false);
    }
  };

  const closeDialog = () => {
    setMode(null);
    setTemporaryPassword("");
    setConfirmTemporaryPassword("");
    setPasswordSet(false);
    setDeleteConfirmation("");
  };

  const saveTemporaryPassword = async (event: FormEvent) => {
    event.preventDefault();
    if (temporaryPassword !== confirmTemporaryPassword) {
      toast.error("Passwords do not match.");
      return;
    }

    setBusy(true);
    try {
      await setOwnerPassword({ data: { pharmacyId: record.id, temporaryPassword } });
      setPasswordSet(true);
      toast.success("Temporary password set.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not set the temporary password.");
    } finally {
      setBusy(false);
    }
  };

  const copyTemporaryPassword = async () => {
    try {
      await navigator.clipboard.writeText(temporaryPassword);
      toast.success("Temporary password copied. Share it securely.");
    } catch {
      toast.error("Could not copy the temporary password.");
    }
  };

  return (
    <div className="flex items-center gap-1">
      <Button
        size="icon"
        variant="ghost"
        aria-label={`Edit ${name}`}
        title="Edit"
        onClick={() => {
          setValues(
            Object.fromEntries(
              recordFields[kind].map((key) => [
                key,
                String(record[key] ?? "") === "—" ? "" : String(record[key] ?? ""),
              ]),
            ),
          );
          setMode("edit");
        }}
      >
        <Pencil className="size-4" />
      </Button>
      <Button
        size="icon"
        variant="ghost"
        title="Delete"
        aria-label={`Delete ${name}`}
        onClick={() => {
          setDeleteConfirmation("");
          setMode("delete");
        }}
      >
        <Trash2 className="size-4" />
      </Button>
      {kind === "pharmacies" && (
        <Button
          size="icon"
          variant="ghost"
          title="Set temporary owner password"
          aria-label={`Set temporary password for ${name}`}
          disabled={busy}
          onClick={() => {
            setTemporaryPassword("");
            setConfirmTemporaryPassword("");
            setPasswordSet(false);
            setMode("password");
          }}
        >
          <KeyRound className="size-4" />
        </Button>
      )}
      {kind !== "profiles" &&
        typeof record["email"] === "string" &&
        record["email"].includes("@") && (
          <>
            <Button
              variant="ghost"
              size="icon"
              title="Send confirmation email"
              aria-label={`Email confirmation to ${name}`}
              disabled={busy}
              onClick={() =>
                void run(
                  () => email({ data: { kind, id: record.id, invite: false } }),
                  "Confirmation email sent",
                )
              }
            >
              <Mail className="size-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              title="Invite to create an account"
              aria-label={`Invite ${name} to create an account`}
              disabled={busy}
              onClick={() => {
                if (
                  window.confirm(
                    `Send ${name} an account invitation? This does not grant staff or administrator access.`,
                  )
                ) {
                  void run(
                    () => email({ data: { kind, id: record.id, invite: true } }),
                    "Account invitation sent",
                  );
                }
              }}
            >
              <UserPlus className="size-4" />
            </Button>
          </>
        )}
      <Dialog
        open={mode !== null}
        onOpenChange={(open) => {
          if (!open) closeDialog();
        }}
      >
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {mode === "edit"
                ? `Edit ${name}`
                : mode === "password"
                  ? `Set temporary password for ${name}`
                  : `Delete ${name}?`}
            </DialogTitle>
          </DialogHeader>
          {mode === "edit" && (
            <form
              className="space-y-3"
              onSubmit={(event) => {
                event.preventDefault();
                void run(
                  () => update({ data: { kind, id: record.id, action: "edit", values } }),
                  "Changes saved",
                );
              }}
            >
              {recordFields[kind].map((key) => (
                <label className="block text-sm" key={key}>
                  {key.replaceAll("_", " ")}
                  <input
                    type={key === "email" ? "email" : "text"}
                    maxLength={key === "allergies" || key === "chronic_conditions" ? 5000 : 200}
                    className="mt-1 w-full rounded-md border border-input bg-background p-2"
                    value={values[key] ?? ""}
                    onChange={(event) => setValues({ ...values, [key]: event.target.value })}
                  />
                </label>
              ))}
              <Button type="submit" disabled={busy}>
                {busy ? "Saving…" : "Save changes"}
              </Button>
            </form>
          )}
          {mode === "password" &&
            (passwordSet ? (
              <div className="space-y-4">
                <p className="text-sm text-muted-foreground">
                  The owner must choose a new password at their next sign-in. Share this temporary
                  password directly and securely.
                </p>
                <div className="break-all rounded-md border bg-muted p-3 font-mono text-sm">
                  {temporaryPassword}
                </div>
                <div className="flex gap-2">
                  <Button type="button" onClick={() => void copyTemporaryPassword()}>
                    <Copy className="size-4" /> Copy password
                  </Button>
                  <Button type="button" variant="outline" onClick={closeDialog}>
                    Done
                  </Button>
                </div>
              </div>
            ) : (
              <form className="space-y-4" onSubmit={(event) => void saveTemporaryPassword(event)}>
                <p className="text-sm text-muted-foreground">
                  This replaces the owner’s current password. They will be prompted to choose a new
                  one at their next sign-in. Do not send the temporary password by email.
                </p>
                <label className="block text-sm">
                  Temporary password
                  <input
                    type="password"
                    autoComplete="new-password"
                    minLength={8}
                    maxLength={128}
                    required
                    className="mt-1 w-full rounded-md border border-input bg-background p-2"
                    value={temporaryPassword}
                    onChange={(event) => setTemporaryPassword(event.target.value)}
                  />
                </label>
                <label className="block text-sm">
                  Confirm temporary password
                  <input
                    type="password"
                    autoComplete="new-password"
                    required
                    className="mt-1 w-full rounded-md border border-input bg-background p-2"
                    value={confirmTemporaryPassword}
                    onChange={(event) => setConfirmTemporaryPassword(event.target.value)}
                  />
                </label>
                <Button
                  type="submit"
                  disabled={
                    busy ||
                    temporaryPassword.length < 8 ||
                    temporaryPassword !== confirmTemporaryPassword
                  }
                >
                  {busy ? "Updating…" : "Set temporary password"}
                </Button>
              </form>
            ))}
          {mode === "delete" && (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">
                {kind === "pharmacies"
                  ? "Permanent deletion cannot be undone. Records with linked business history cannot be deleted. Type DELETE below to confirm."
                  : "Permanent deletion cannot be undone. Records with linked business history cannot be deleted."}
              </p>
              {kind === "pharmacies" && (
                <label className="block text-sm">
                  Type {pharmacyDeleteConfirmation} to confirm
                  <input
                    aria-label={`Type ${pharmacyDeleteConfirmation} to confirm pharmacy deletion`}
                    autoComplete="off"
                    spellCheck={false}
                    className="mt-1 w-full rounded-md border border-input bg-background p-2"
                    value={deleteConfirmation}
                    onChange={(event) => setDeleteConfirmation(event.target.value)}
                  />
                </label>
              )}
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" onClick={closeDialog}>
                  Cancel
                </Button>
                <Button
                  variant="destructive"
                  disabled={
                    busy ||
                    (kind === "pharmacies" && deleteConfirmation !== pharmacyDeleteConfirmation)
                  }
                  onClick={() =>
                    void run(
                      () =>
                        update({
                          data: {
                            kind,
                            id: record.id,
                            action: "delete",
                            values: {},
                            ...(kind === "pharmacies" ? { confirmation: deleteConfirmation } : {}),
                          },
                        }),
                      "Record deleted",
                    )
                  }
                >
                  Delete
                </Button>
                {kind === "suppliers" && (
                  <Button
                    variant="outline"
                    disabled={busy}
                    onClick={() =>
                      void run(
                        () =>
                          update({
                            data: { kind, id: record.id, action: "deactivate", values: {} },
                          }),
                        "Supplier deactivated",
                      )
                    }
                  >
                    Deactivate instead
                  </Button>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
