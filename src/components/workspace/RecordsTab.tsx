import { useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { ShiftSettings } from "./ShiftSettings";
import { RecordActions } from "@/components/common/RecordActions";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Pencil, Eye } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { EntryService } from "@/lib/pharmacy-service";
import { ENTRY_MODELS, type EntryModule, type EntryRow } from "@/lib/entry-model";
import type { Workspace } from "@/lib/pharmacy-types";
import { can } from "@/lib/workspace";
import { EntryForm } from "./EntryForm";
import { Empty, SectionHeader, Modal } from "./ws-ui";

export function RecordsTab({ ws, module }: { ws: Workspace; module: EntryModule }) {
  const qc = useQueryClient();
  const { user } = useAuth();
  const [editing, setEditing] = useState<EntryRow | null>(null);
  const [preview, setPreview] = useState<EntryRow | null>(null);
  const { data: rows = [], isLoading } = useQuery({
    queryKey: ["entry", ws.id, module, user?.id ?? "", ws.role, ws.access?.revision ?? ""],
    queryFn: () => EntryService.list(ws.id, module),
  });
  const { data: refs = {} } = useQuery({
    queryKey: ["entry-refs", ws.id, user?.id ?? "", ws.role, ws.access?.revision ?? ""],
    queryFn: () => EntryService.references(ws.id),
  });
  const editable = can(
    ws,
    module === "settings"
      ? "manageStaff"
      : module === "branches"
        ? "manageBranches"
        : "manageStock",
    ws.status,
  );
  return (
    <div className="space-y-5">
      <SectionHeader
        title={ENTRY_MODELS[module].label}
        action={
          editable && (
            <Button
              size="sm"
              onClick={() => setEditing(module === "settings" ? (rows[0] ?? {}) : {})}
            >
              {module === "settings" ? <Pencil /> : <Plus />}
              {module === "settings" ? "Edit settings" : "Add record"}
            </Button>
          )
        }
      />
      {isLoading ? (
        <Empty>Loading…</Empty>
      ) : !rows.length ? (
        <Empty>No records yet.</Empty>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="border-b border-border">
                {ENTRY_MODELS[module].fields.slice(0, 6).map((f) => (
                  <th className="py-3 px-2" key={f.key}>
                    {f.label}
                  </th>
                ))}
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r["id"]} className="border-b border-border">
                  {ENTRY_MODELS[module].fields.slice(0, 6).map((f) => (
                    <td key={f.key} className="p-2">
                      {r[f.key] || "—"}
                    </td>
                  ))}
                  <td>
                    <Button variant="ghost" size="sm" onClick={() => setPreview(r)}>
                      <Eye />
                      Preview
                    </Button>
                    {editable &&
                      (module === "suppliers" ? (
                        <RecordActions
                          kind="suppliers"
                          record={r}
                          onChanged={() => {
                            void qc.invalidateQueries({ queryKey: ["entry", ws.id] });
                            void qc.invalidateQueries({ queryKey: ["entry-refs", ws.id] });
                          }}
                        />
                      ) : (
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Edit ${r["name"] ?? r["id"]}`}
                          onClick={() => setEditing(r)}
                        >
                          <Pencil />
                        </Button>
                      ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {preview && (
        <Modal
          title={`${ENTRY_MODELS[module].label} preview`}
          onClose={() => setPreview(null)}
          contained
        >
          <dl className="overflow-auto p-5 space-y-3 text-sm">
            {ENTRY_MODELS[module].fields.map((f) => (
              <div key={f.key}>
                <dt className="text-xs text-slate-500">{f.label}</dt>
                <dd>{preview[f.key] || "—"}</dd>
              </div>
            ))}
          </dl>
        </Modal>
      )}
      {module === "settings" && <ShiftSettings ws={ws} section="shifts" />}
      {editing && (
        <EntryForm
          module={module}
          businessType={ws.business_type}
          initial={editing}
          references={refs}
          existing={rows}
          onClose={() => setEditing(null)}
          onSave={async (r) => {
            await EntryService.save(ws.id, module, r, editing["id"]);
            toast.success("Saved");
            void qc.invalidateQueries({ queryKey: ["entry", ws.id] });
            void qc.invalidateQueries({ queryKey: ["entry-refs", ws.id] });
            void qc.invalidateQueries({ queryKey: ["ws", ws.id] });
          }}
        />
      )}
    </div>
  );
}
