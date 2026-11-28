import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { WorkspaceService, type BusinessShelf } from "@/lib/pharmacy-service";
import type { Workspace } from "@/lib/pharmacy-types";
import { can } from "@/lib/workspace";
import { cardCls, errorText, Field, ghostBtn, inputCls, Modal, primaryBtn } from "./ws-ui";
export function ShelvesTab({ ws }: { ws: Workspace }) {
  const qc = useQueryClient(),
    editable = can(ws, "manageStaff", ws.status);
  const shelves = useQuery({
    queryKey: ["shelves", ws.id],
    queryFn: () => WorkspaceService.getShelves(ws.id),
  });
  const branches = useQuery({
    queryKey: ["ws", ws.id, "branches"],
    queryFn: () => WorkspaceService.getBranches(ws.id),
  });
  const [editing, setEditing] = useState<Partial<BusinessShelf> | null>(null);
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const persist = async (shelf: Partial<BusinessShelf>) => {
    setBusy(true);
    setError("");
    try {
      await WorkspaceService.saveShelf(
        ws.id,
        {
          name: shelf.name ?? "",
          code: shelf.code ?? "",
          branch_id: shelf.branch_id ?? "",
          description: shelf.description ?? "",
          is_active: shelf.is_active ?? true,
        },
        shelf.id,
      );
      await qc.invalidateQueries({ queryKey: ["shelves", ws.id] });
      setEditing(null);
      toast.success("Shelf saved");
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className={`${cardCls} p-5 space-y-4`}>
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h2 className="font-black">Shelves & Storage Locations</h2>
          <p className="text-xs text-slate-500">
            Name physical storage locations by branch. Archiving keeps the location record; this
            does not move product stock.
          </p>
        </div>
        {editable && (
          <button
            className={primaryBtn}
            disabled={
              !branches.data?.some((b) => b.is_active) || shelves.isError || shelves.isLoading
            }
            onClick={() => {
              setError("");
              setEditing({
                branch_id:
                  branches.data?.find((b) => b.is_active && b.is_main)?.id ??
                  branches.data?.find((b) => b.is_active)?.id ??
                  "",
                is_active: true,
              });
            }}
          >
            Add shelf
          </button>
        )}
      </div>
      <label className="block text-sm">
        Search shelves
        <input
          className={`${inputCls} mt-1`}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Name or code"
        />
      </label>
      {shelves.isLoading && <p>Loading shelves…</p>}
      {(shelves.error || branches.error) && (
        <p role="alert">{errorText(shelves.error ?? branches.error)}</p>
      )}
      {error && !editing && <p role="alert">{error}</p>}
      {branches.data && !branches.data.some((b) => b.is_active) && (
        <p className="text-sm text-slate-500">
          Create or reopen a branch before adding active shelves.
        </p>
      )}
      {shelves.data
        ?.filter((s) => `${s.name} ${s.code}`.toLowerCase().includes(search.toLowerCase()))
        .map((s) => (
          <div key={s.id} className="flex flex-wrap justify-between gap-3 border-t pt-4">
            <div>
              <h3 className="font-bold">
                {s.name} <span className="text-xs text-slate-500">{s.code}</span>
              </h3>
              <p className="text-xs text-slate-500">
                {branches.data?.find((b) => b.id === s.branch_id)?.name ?? "Branch unavailable"} ·{" "}
                {s.is_active ? "Active" : "Archived"}
              </p>
              {s.description && <p className="text-sm">{s.description}</p>}
            </div>
            {editable && (
              <div className="flex gap-2 items-center">
                <button
                  className={ghostBtn}
                  disabled={busy}
                  onClick={() => {
                    setError("");
                    setEditing(s);
                  }}
                >
                  Edit {s.code}
                </button>
                <button
                  className={ghostBtn}
                  disabled={busy}
                  onClick={() => void persist({ ...s, is_active: !s.is_active })}
                >
                  {s.is_active ? "Archive" : "Restore"} {s.code}
                </button>
              </div>
            )}
          </div>
        ))}
      {shelves.data &&
        !shelves.data.some((s) =>
          `${s.name} ${s.code}`.toLowerCase().includes(search.toLowerCase()),
        ) && (
          <p className="text-sm text-slate-500">
            No shelves match. Add a shelf to label your branch’s storage locations.
          </p>
        )}
      {editing && (
        <Modal
          title={editing.id ? "Edit shelf" : "Add shelf"}
          onClose={() => setEditing(null)}
          contained
        >
          <form
            className="flex flex-col min-h-0"
            onSubmit={(e) => {
              e.preventDefault();
              void persist(editing);
            }}
          >
            <div className="overflow-y-auto p-5 space-y-3">
              <Field label="Shelf name">
                <input
                  className={inputCls}
                  required
                  maxLength={100}
                  value={editing.name ?? ""}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                />
              </Field>
              <Field label="Shelf code">
                <input
                  className={inputCls}
                  required
                  pattern="[A-Za-z0-9][A-Za-z0-9_-]{0,39}"
                  maxLength={40}
                  value={editing.code ?? ""}
                  onChange={(e) => setEditing({ ...editing, code: e.target.value })}
                />
              </Field>
              <Field label="Branch">
                <select
                  className={inputCls}
                  required
                  value={editing.branch_id ?? ""}
                  onChange={(e) => setEditing({ ...editing, branch_id: e.target.value })}
                >
                  <option value="">Select branch</option>
                  {branches.data?.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                      {b.is_active ? "" : " (closed)"}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Description / directions">
                <textarea
                  className={inputCls}
                  maxLength={500}
                  value={editing.description ?? ""}
                  onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                />
              </Field>
              {error && (
                <p role="alert" className="text-sm text-rose-700">
                  {error}
                </p>
              )}
            </div>
            <div className="shrink-0 border-t p-4 flex justify-end gap-2">
              <button
                type="button"
                className={ghostBtn}
                disabled={busy}
                onClick={() => setEditing(null)}
              >
                Cancel
              </button>
              <button type="submit" className={primaryBtn} disabled={busy}>
                {busy ? "Saving…" : "Save shelf"}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </section>
  );
}
