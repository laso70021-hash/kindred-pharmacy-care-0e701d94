import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { AdminDemoService } from "@/lib/pharmacy-service";
import { demoDeleteConfirmation, type DemoBusiness, type DemoPreview } from "@/lib/demo-cleanup";
import { toast } from "sonner";
import {
  Field,
  Modal,
  errorText,
  ghostBtn,
  inputCls,
  primaryBtn,
} from "@/components/workspace/ws-ui";
import { formatNumber } from "@/lib/utils";

/** Shared admin control; neither pharmacy nor supplier owners can access these actions. */
export function AdminDemoManager({ onChanged }: { onChanged: () => void }) {
  const { isSuperAdmin, user } = useAuth(),
    qc = useQueryClient();
  const [open, setOpen] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [search, setSearch] = useState(""),
    [selected, setSelected] = useState<string[]>([]),
    [preview, setPreview] = useState<DemoPreview>();
  const [mark, setMark] = useState<DemoBusiness>(),
    [name, setName] = useState(""),
    [confirmation, setConfirmation] = useState("");
  const [attempt, setAttempt] = useState<{ ids: string[]; hash: string; request: string }>();
  const query = useQuery({
    queryKey: ["admin-demo-registry", user?.id],
    queryFn: () => AdminDemoService.registry(),
    enabled: open && isSuperAdmin,
    retry: false,
  });
  const refresh = async () => {
    await query.refetch();
    onChanged();
    await qc.invalidateQueries({ predicate: (q) => q.queryKey[0] !== "admin-demo-registry" });
  };
  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const clearPreview = () => {
    setPreview(undefined);
    setConfirmation("");
    setAttempt(undefined);
  };
  const close = () => {
    if (busy) return;
    setOpen(false);
    setSelected([]);
    setMark(undefined);
    setName("");
    setError("");
    clearPreview();
  };
  const submit = () =>
    void run(async () => {
      if (!preview || preview.blockers.length || confirmation !== demoDeleteConfirmation) return;
      const value = attempt ?? {
        ids: [...selected].sort(),
        hash: preview.hash,
        request: crypto.randomUUID(),
      };
      setAttempt(value);
      const result = await AdminDemoService.remove(value.ids, value.hash, value.request);
      toast.success("Demo business records deleted");
      setSelected([]);
      clearPreview();
      await refresh();
      if (result.pending_files !== 0)
        setError(
          result.cleanup_error ?? "Private files still need cleanup. Use Retry file cleanup below.",
        );
    });
  if (!isSuperAdmin) return null;
  return (
    <>
      <button className={ghostBtn} onClick={() => setOpen(true)}>
        Manage demo businesses
      </button>
      {open && (
        <Modal title="Manage demo businesses" contained onClose={close}>
          <div className="overflow-y-auto p-5 space-y-5">
            <p className="text-sm text-slate-600">
              Only businesses explicitly marked as demos can be removed here. Deletion removes their
              business records and private files. User accounts and shared platform settings are
              kept.
            </p>
            {error && (
              <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">
                {error}
              </p>
            )}
            {query.isPending ? (
              <p role="status">Loading businesses…</p>
            ) : query.isError ? (
              <p role="alert">
                {errorText(query.error)}{" "}
                <button className={ghostBtn} onClick={() => void query.refetch()}>
                  Try again
                </button>
              </p>
            ) : (
              <>
                <div className="flex flex-wrap items-end gap-3 justify-between">
                  <Field label="Find a business">
                    <input
                      className={inputCls}
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Business name"
                    />
                  </Field>
                  <button
                    className={ghostBtn}
                    disabled={busy || !!attempt}
                    onClick={() => {
                      setSelected(query.data.businesses.filter((b) => b.is_demo).map((b) => b.id));
                      clearPreview();
                    }}
                  >
                    Select all marked demos
                  </button>
                </div>
                <div className="rounded-xl border overflow-auto max-h-64">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-500">
                      <tr>
                        <th className="p-3">Select</th>
                        <th>Business</th>
                        <th>Type</th>
                        <th>Classification</th>
                        <th className="p-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {query.data.businesses
                        .filter((b) => b.name.toLowerCase().includes(search.toLowerCase()))
                        .map((b) => (
                          <tr key={b.id} className="border-t">
                            <td className="p-3">
                              <input
                                aria-label={`Select ${b.name}`}
                                type="checkbox"
                                checked={selected.includes(b.id)}
                                disabled={!b.is_demo || busy || !!attempt}
                                onChange={(e) => {
                                  setSelected((ids) =>
                                    e.target.checked
                                      ? [...ids, b.id]
                                      : ids.filter((id) => id !== b.id),
                                  );
                                  clearPreview();
                                }}
                              />
                            </td>
                            <td className="font-bold">
                              {b.name}
                              <div className="font-normal text-[10px] text-slate-400">
                                {b.id.slice(0, 8)}
                              </div>
                            </td>
                            <td className="capitalize">{b.business_type}</td>
                            <td>
                              {b.is_demo ? (
                                <span className="rounded bg-amber-100 px-2 py-1 text-amber-900">
                                  Demo
                                </span>
                              ) : (
                                "Regular business"
                              )}
                            </td>
                            <td className="p-3 text-right">
                              <button
                                className={ghostBtn}
                                disabled={busy || !!attempt}
                                onClick={() => {
                                  setMark(b);
                                  setName("");
                                  setError("");
                                }}
                              >
                                {b.is_demo ? "Remove demo label" : "Mark as demo"}
                              </button>
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
                {mark && (
                  <section
                    className="rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-3"
                    aria-label="Change demo classification"
                  >
                    <p className="text-sm">
                      {mark.is_demo ? "Remove the demo label from" : "Mark as a demo:"}{" "}
                      <b>{mark.name}</b>
                    </p>
                    <p className="text-xs text-slate-600">
                      Use the demo label only for test businesses. It enables permanent deletion of
                      their records.
                    </p>
                    <Field label="Type the exact business name">
                      <input
                        className={inputCls}
                        value={name}
                        disabled={busy}
                        onChange={(e) => setName(e.target.value)}
                      />
                    </Field>
                    <div className="flex gap-2">
                      <button
                        className={ghostBtn}
                        disabled={busy}
                        onClick={() => setMark(undefined)}
                      >
                        Cancel classification
                      </button>
                      <button
                        className={primaryBtn}
                        disabled={busy || name !== mark.name}
                        onClick={() =>
                          void run(async () => {
                            await AdminDemoService.mark(mark.id, !mark.is_demo, name);
                            setMark(undefined);
                            setSelected([]);
                            clearPreview();
                            await refresh();
                          })
                        }
                      >
                        Confirm classification
                      </button>
                    </div>
                  </section>
                )}
                {preview && (
                  <section
                    className="rounded-xl border border-red-200 p-4 space-y-3"
                    aria-label="Demo deletion preview"
                  >
                    <h3 className="font-bold">Deletion preview</h3>
                    <ul className="text-sm list-disc pl-5">
                      {preview.targets.map((b) => (
                        <li key={b.id}>
                          {b.name} · {b.business_type}
                        </li>
                      ))}
                    </ul>
                    <p className="text-sm">
                      <b>{formatNumber(preview.total_rows)}</b> records and{" "}
                      <b>{formatNumber(preview.files)}</b> private files
                    </p>
                    <details className="text-xs">
                      <summary className="cursor-pointer font-bold">Record breakdown</summary>
                      <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1 mt-2">
                        {preview.counts.map((c) => (
                          <li key={c.table} className="capitalize">
                            {c.table.replaceAll("_", " ")}: {formatNumber(c.count)}
                          </li>
                        ))}
                      </ul>
                    </details>
                    {preview.blockers.length ? (
                      <div role="alert" className="text-sm text-red-700">
                        <b>Deletion blocked: records are linked outside this selection.</b>
                        <p>
                          Include the connected demo businesses. Records belonging to regular
                          businesses will be preserved.
                        </p>
                        <ul className="list-disc pl-4 mt-2">
                          {[...new Set(preview.blockers.map((b) => b.reason))].map((reason) => (
                            <li key={reason}>{reason}</li>
                          ))}
                        </ul>
                      </div>
                    ) : (
                      <>
                        <p className="text-sm text-red-700">
                          This permanently deletes the listed demo records. It cannot be undone.
                        </p>
                        <Field label={`Type ${demoDeleteConfirmation} to confirm`}>
                          <input
                            className={inputCls}
                            value={confirmation}
                            disabled={busy || !!attempt}
                            onChange={(e) => setConfirmation(e.target.value)}
                            autoComplete="off"
                          />
                        </Field>
                      </>
                    )}
                  </section>
                )}
                {!!query.data.jobs.length && (
                  <section className="border rounded-xl p-4 space-y-3">
                    <h3 className="font-bold text-sm">Private file cleanup</h3>
                    {query.data.jobs.map((job) => (
                      <div
                        key={job.id}
                        className="flex flex-wrap justify-between items-center gap-2 text-xs"
                      >
                        <span>
                          {job.targets.map((b) => b.name).join(", ")} · {job.pending_files} files
                          remaining
                        </span>
                        <button
                          className={ghostBtn}
                          disabled={busy}
                          onClick={() =>
                            void run(async () => {
                              const result = await AdminDemoService.cleanup(job.id);
                              await refresh();
                              if (result.pending_files !== 0)
                                setError(
                                  result.cleanup_error ?? "Some private files still need cleanup.",
                                );
                              else toast.success("Private file cleanup completed");
                            })
                          }
                        >
                          Retry file cleanup
                        </button>
                      </div>
                    ))}
                  </section>
                )}
              </>
            )}
          </div>
          <div className="shrink-0 border-t p-4 flex justify-end gap-2">
            <button className={ghostBtn} disabled={busy} onClick={close}>
              Close
            </button>
            {preview && attempt ? (
              <button className={primaryBtn} disabled={busy} onClick={submit}>
                Retry same deletion
              </button>
            ) : preview && !preview.blockers.length ? (
              <button
                className="rounded-xl px-4 py-2 text-xs font-bold bg-red-600 text-white disabled:opacity-50"
                disabled={busy || confirmation !== demoDeleteConfirmation}
                onClick={submit}
              >
                Permanently delete selected demos
              </button>
            ) : (
              <button
                className={primaryBtn}
                disabled={busy || !selected.length || !!mark || query.isError}
                onClick={() =>
                  void run(async () => {
                    setPreview(await AdminDemoService.preview([...selected].sort()));
                    setConfirmation("");
                  })
                }
              >
                {busy ? "Working…" : "Preview deletion"}
              </button>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}
