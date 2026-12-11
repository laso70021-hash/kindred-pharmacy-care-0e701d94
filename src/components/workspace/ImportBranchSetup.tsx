import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { EntryService } from "@/lib/pharmacy-service";
import { hasPermission } from "@/lib/access";
import { isReadOnly } from "@/lib/workspace";
import type { Workspace } from "@/lib/pharmacy-types";
import { EntryForm } from "./EntryForm";
import { Modal, ghostBtn, primaryBtn } from "./ws-ui";

/** Reuse the normal branch transaction and its tenant/role/plan checks. */
export function ImportBranchSetup({ ws }: { ws: Workspace }) {
  const [open, setOpen] = useState(false);
  const client = useQueryClient();
  const canCreate = !isReadOnly(ws.status, ws.role) && (ws.access
    ? hasPermission(ws, "branches.create", null, true)
    : ws.role === "owner" || ws.role === "admin");
  const entries = useQuery({
    queryKey: ["entry", ws.id, "branches"],
    queryFn: () => EntryService.list(ws.id, "branches"),
    enabled: open && canCreate,
  });
  const refs = useQuery({
    queryKey: ["entry-refs", ws.id, "branches", ws.access?.revision],
    queryFn: () => EntryService.references(ws.id, "branches"),
    enabled: open && canCreate,
  });
  return <>
    <div role="status" className="rounded-xl border border-blue-200 bg-blue-50 p-4 space-y-2 text-sm">
      <p className="font-bold">Set up a branch to complete your import</p>
      <p>You can upload and review your template below. Select an active branch above before validating or saving products and stock.</p>
      {canCreate
        ? <button type="button" className={primaryBtn} onClick={() => setOpen(true)}>Add branch</button>
        : <p>Ask your business owner to create or activate a branch and assign you access.</p>}
    </div>
    {open && canCreate && (entries.isError || refs.isError
      ? <Modal title="Add branch" onClose={() => setOpen(false)}>
          <p role="alert">Branch details could not load. Please try again.</p>
          <button type="button" className={ghostBtn} onClick={() => { void entries.refetch(); void refs.refetch(); }}>Try again</button>
        </Modal>
      : entries.isPending || refs.isPending
        ? <Modal title="Add branch" onClose={() => setOpen(false)}><p role="status">Loading branch details…</p></Modal>
        : <EntryForm module="branches" existing={entries.data} references={refs.data}
            initial={{ name: ws.name, is_main: entries.data.length ? "false" : "true", is_active: "true" }}
            onClose={() => setOpen(false)} onSave={async row => {
              await EntryService.save(ws.id, "branches", row);
              await Promise.all([
                client.invalidateQueries({ queryKey: ["ws", ws.id, "branches"] }),
                client.invalidateQueries({ queryKey: ["entry", ws.id, "branches"] }),
                client.invalidateQueries({ queryKey: ["entry-refs", ws.id] }),
              ]);
            }} />)}
  </>;
}
