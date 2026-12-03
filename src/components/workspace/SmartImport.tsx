import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { WorkspaceService } from "@/lib/pharmacy-service";
import type { Workspace } from "@/lib/pharmacy-types";
import type { EntryRow } from "@/lib/entry-model";
import {
  SMART_COLUMNS,
  type SmartChange,
  type SmartIssue,
  type SmartImportMode,
} from "@/lib/smart-import";
import {
  parseSmartImport,
  autofillSmartImport,
  validateSmartImport,
  commitSmartImport,
} from "@/lib/smart-import.functions";
import { readCovloDocument, DOCUMENT_ACCEPT } from "@/lib/covlo-document-reader";
import { startCovloDocument, readCovloLegacyDoc } from "@/lib/covlo-document.functions";
import { reviewProductRows } from "@/lib/covlo-documents";
import { prepareInventoryImport, createInventorySkuAllocator } from "@/lib/inventory-import";
import { InventoryImportCamera } from "./InventoryImportCamera";
import { readSmartTable } from "@/lib/smart-import-table";
import { useAuth } from "@/hooks/useAuth";
import {
  getSmartImportMemory,
  rememberSmartImportTask,
  forgetSmartImportTask,
  planSmartImportTask,
} from "@/lib/smart-import-task.functions";
import {
  transformSmartRows,
  automatedColumns,
  type SmartTransformation,
} from "@/lib/smart-import-transforms";
import { SmartImportFillTools } from "./SmartImportFillTools";
import { SmartImportReadiness } from "./SmartImportReadiness";
import { SmartImportDateInput } from "./SmartImportDateInput";
import { smartDraftKey, readSmartDraft, writeSmartDraft } from "@/lib/smart-import-draft";
import { Modal, ghostBtn, primaryBtn } from "./ws-ui";
import { DataMapBusinessCanvas } from "./DataMapBusinessCanvas";
import {
  unavailableCell,
  editCompletionRow,
  claimCompletions,
  cellKey,
  hasCellValue,
  type RowHints,
  type OwnedCells,
} from "@/lib/smart-cell-completion";
import "./smart-import.css";

export default function SmartImport({
  ws,
  autoPrepare = false,
}: {
  ws: Workspace;
  autoPrepare?: boolean;
}) {
  const preparing = useRef<string | null>(null);
  const [routedDocuments, setRoutedDocuments] = useState<{ file: File; summary: string }[]>([]);
  const [routedFile, setRoutedFile] = useState<File | null>(null);
  const ownedCells = useRef<OwnedCells>({});
  const [cellHints, setCellHints] = useState<RowHints[]>([]);
  const [newCategoryNames, setNewCategoryNames] = useState<string[]>([]);
  const [fileErrors, setFileErrors] = useState<string[]>([]);
  const query = useQueryClient();
  const { user } = useAuth();
  const { data: branches = [] } = useQuery({
    queryKey: ["ws", ws.id, "branches"],
    queryFn: () => WorkspaceService.getBranches(ws.id),
  });
  const [branchId, setBranchId] = useState(ws.active_branch_id ?? ""),
    [files, setFiles] = useState<File[]>([]),
    [camera, setCamera] = useState(false);
  const [rows, setRows] = useState<EntryRow[]>([]),
    [sources, setSources] = useState<string[]>([]),
    [changes, setChanges] = useState<SmartChange[]>([]),
    [issues, setIssues] = useState<SmartIssue[]>([]);
  const [excluded, setExcluded] = useState<Set<number>>(new Set()),
    [filter, setFilter] = useState("all"),
    [page, setPage] = useState(0);
  const [busy, setBusy] = useState(""),
    [warnings, setWarnings] = useState<string[]>([]),
    [message, setMessage] = useState(""),
    [reviewed, setReviewed] = useState(false),
    [confirm, setConfirm] = useState(false),
    [validating, setValidating] = useState(false);
  const [mode, setMode] = useState<SmartImportMode>("receive");
  const [task, setTask] = useState(""),
    [useMemory, setUseMemory] = useState(true),
    [learn, setLearn] = useState(true),
    [operations, setOperations] = useState<SmartTransformation[]>([]);
  const getMemory = useServerFn(getSmartImportMemory),
    rememberTask = useServerFn(rememberSmartImportTask),
    forgetTask = useServerFn(forgetSmartImportTask),
    planTask = useServerFn(planSmartImportTask);
  const memoryKey = ["smart-import-memory", user?.id, ws.id, branchId];
  const { data: memories = [], error: memoryError } = useQuery({
    queryKey: memoryKey,
    queryFn: () => getMemory({ data: { pharmacyId: ws.id, branchId } }),
    enabled: !!user?.id && !!branchId,
    retry: false,
  });
  const parse = useServerFn(parseSmartImport),
    autofill = useServerFn(autofillSmartImport),
    validate = useServerFn(validateSmartImport),
    commit = useServerFn(commitSmartImport);
  const scope = useRef(""),
    scopeId = useRef(""),
    scopeVersion = useRef(0);
  if (scopeId.current !== `${user?.id}:${ws.id}:${branchId}`) {
    scopeId.current = `${user?.id}:${ws.id}:${branchId}`;
    scope.current = `${scopeId.current}:${++scopeVersion.current}`;
  }
  const mounted = useRef(true),
    version = useRef(0),
    validation = useRef(0);
  const draftScope = useRef(""),
    skipDraftWrite = useRef(false);
  const draftKey = user?.id && branchId ? smartDraftKey(user.id, ws.id, branchId) : "";
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    setRows([]);
    ownedCells.current = {};
    setCellHints([]);
    setChanges([]);
    setIssues([]);
    setSources([]);
    setWarnings([]);
    setFileErrors([]);
    setReviewed(false);
    setExcluded(new Set());
    setConfirm(false);
    setBusy("");
    setTask("");
    setOperations([]);
    setValidating(false);
    version.current++;
    validation.current++;
    draftScope.current = draftKey;
    skipDraftWrite.current = true;
    let saved = null;
    try {
      saved = draftKey ? readSmartDraft(sessionStorage, draftKey) : null;
    } catch {
      /* Storage can be disabled by the browser. */
    }
    if (saved) {
      setRows(saved.rows);
      ownedCells.current = saved.ownedCells ?? {};
      setSources(saved.sources);
      setChanges(saved.changes);
      setExcluded(new Set(saved.excluded));
      setMode(saved.mode);
      setTask(saved.task);
      setOperations(saved.operations);
      setMessage(
        "Restored your draft from this browser session. Recheck the data and confirm your review before importing.",
      );
    }
    // Scope changes restore only the current account/business/branch draft.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ws.id, branchId, user?.id]);
  useEffect(() => {
    if (skipDraftWrite.current) {
      skipDraftWrite.current = false;
      return;
    }
    if (!draftKey || draftScope.current !== draftKey || !rows.length) return;
    try {
      writeSmartDraft(sessionStorage, draftKey, {
        rows,
        sources,
        changes: changes.slice(-5000),
        excluded: [...excluded],
        mode,
        task,
        operations,
        updatedAt: new Date().toISOString(),
        ownedCells: ownedCells.current,
      });
    } catch {
      setMessage(
        "This browser could not save the recovery draft. Keep this page open until you finish.",
      );
    }
  }, [draftKey, rows, sources, changes, excluded, mode, task, operations]);
  const branch = branches.find((branch) => branch.id === branchId && branch.is_active);
  const documentScope = { pharmacyId: ws.id, branchId };
  const context = { ...documentScope, mode };
  const current = (key: string) => mounted.current && scope.current === key;
  const check = async (next: EntryRow[], nextMode = mode) => {
    if (!next.length) return;
    const key = scope.current,
      stamp = version.current,
      request = ++validation.current;
    setValidating(true);
    try {
      const result = await validate({ data: { ...context, mode: nextMode, rows: next } });
      if (current(key) && stamp === version.current && request === validation.current) {
        setRows(result.rows);
        if (result.cellHints)
          setCellHints((previous) =>
            result.cellHints.map((hints, index) =>
              Object.fromEntries(
                Object.entries(hints).map(([column, hint]) => [
                  column,
                  hint.kind === "unavailable" && previous[index]?.[column]?.kind === "suggested"
                    ? previous[index]![column]!
                    : hint,
                ]),
              ),
            ),
          );
        if (result.completionEvidence?.length) {
          ownedCells.current = claimCompletions(ownedCells.current, result.completionEvidence);
          setChanges((previous) => [...previous, ...result.completionEvidence]);
        }
        setIssues(result.issues);
        setNewCategoryNames(result.newCategories ?? []);
        if (result.referenceWarnings?.length)
          setWarnings((previous) => [...new Set([...previous, ...result.referenceWarnings])]);
        if (result.normalizations?.length)
          setChanges((previous) => [...previous, ...result.normalizations]);
      }
    } catch (error) {
      if (current(key) && stamp === version.current && request === validation.current) {
        const reason =
          error instanceof Error
            ? error.message
            : "Validation unavailable. Reconnect and validate again.";
        setMessage(reason);
        setIssues([{ row: 0, column: "validation", reason }]);
      }
    } finally {
      if (current(key) && request === validation.current) setValidating(false);
    }
  };
  const fix = async (
    initial: EntryRow[],
    initialChanges: SmartChange[] = [],
    sourceGroups = sources,
  ) => {
    const key = scope.current,
      next = initial.map((row) => ({ ...row })),
      evidence = [...initialChanges];
    const notes: string[] = [];
    const transforms: SmartTransformation[] = [];
    let saved = memories;
    if (useMemory && user?.id) {
      try {
        saved = await query.fetchQuery({
          queryKey: memoryKey,
          queryFn: () => getMemory({ data: { pharmacyId: ws.id, branchId } }),
          staleTime: 0,
        });
      } catch {
        saved = [];
        notes.push("Task memory unavailable. This upload uses current source data only.");
      }
      if (!current(key)) return null;
    }
    if (useMemory)
      for (const memory of [...saved].reverse()) {
        const columns = new Set(memory.operations.map((operation) => operation.column));
        for (let i = transforms.length - 1; i >= 0; i--)
          if (columns.has(transforms[i]!.column)) transforms.splice(i, 1);
        transforms.push(...memory.operations);
      }
    // A new task takes precedence over older rules targeting the same column.
    if (
      task.trim() ||
      (useMemory && saved.some((memory) => !memory.operations.length && memory.task))
    ) {
      setBusy("Planning the current task…");
      const plan = await planTask({
        data: { pharmacyId: ws.id, branchId, task, rows: next.slice(0, 40), useMemory },
      });
      if (!current(key)) return null;
      for (let i = transforms.length - 1; i >= 0; i--)
        if ((plan.skipColumns ?? []).includes(transforms[i]!.column)) transforms.splice(i, 1);
      for (const operation of plan.operations) {
        for (let i = transforms.length - 1; i >= 0; i--)
          if (transforms[i]!.column === operation.column) transforms.splice(i, 1);
        transforms.push(operation);
      }
      notes.push(...plan.unresolved.map((item) => `${item.column}: ${item.reason}`));
    }
    for (const operation of transforms) {
      try {
        const result = transformSmartRows(next, operation, {
          sources: sourceGroups,
          excluded,
          automated: true,
        });
        next.splice(0, next.length, ...result.rows);
        evidence.push(...result.changes);
      } catch (error) {
        notes.push(error instanceof Error ? error.message : "Remembered rule was not applicable.");
      }
    }
    setOperations(transforms);
    for (let start = 0; start < next.length; start += 40) {
      if (!current(key)) return null;
      setBusy(
        `AI Fix: TMDA verification and correction · ${start + 1}–${Math.min(start + 40, next.length)} of ${next.length}`,
      );
      const result = await autofill({
        data: {
          ...context,
          rows: next.slice(start, start + 40),
          reservedSkus: next.map((row) => row["sku"] ?? ""),
          reservedBarcodes: next.map((row) => row["barcode"] ?? ""),
        },
      });
      if (!current(key)) return null;
      next.splice(start, result.rows.length, ...result.rows);
      if (result.cellHints)
        setCellHints((previous) => {
          const hints = [...previous];
          hints.splice(start, result.cellHints.length, ...result.cellHints);
          return hints;
        });
      ownedCells.current = claimCompletions(
        ownedCells.current,
        result.evidence.map((change) => ({ ...change, row: change.row + start })),
      );
      evidence.push(...result.evidence.map((change) => ({ ...change, row: change.row + start })));
      notes.push(...result.warnings);
    }
    if (!current(key)) return null;
    ownedCells.current = claimCompletions(
      ownedCells.current,
      initialChanges.filter(
        (change) =>
          /^(System-generated internal SKU|Configured product default|Dosage form explicitly|Strength explicitly|Parenthetical text)/.test(
            change.source,
          ) && next[change.row - 2]?.[change.field] === change.value,
      ),
    );
    setRows(next);
    setChanges(evidence);
    setReviewed(false);
    version.current++;
    if (notes.length) setWarnings((previous) => [...new Set([...previous, ...notes])]);
    await check(next);
    return next;
  };
  const load = async (inputFiles = files) => {
    if (!branch || !inputFiles.length || busy || preparing.current === scope.current) return;
    preparing.current = scope.current;
    const key = scope.current,
      next: EntryRow[] = [],
      names: string[] = [],
      evidence: SmartChange[] = [],
      failures: string[] = [],
      advisoryNotes: string[] = [];
    const recommendations: { file: File; summary: string }[] = [];
    let failedFiles = 0;
    version.current++;
    validation.current++;
    setValidating(false);
    setWarnings([]);
    setFileErrors([]);
    setRoutedDocuments([]);
    setSources([]);
    setBusy("Reading uploaded files…");
    setMessage("");
    setReviewed(false);
    setConfirm(false);
    setRows([]);
    ownedCells.current = {};
    setCellHints([]);
    setChanges([]);
    setExcluded(new Set());
    try {
      for (const [fileIndex, file] of inputFiles.entries()) {
        if (!current(key)) return;
        try {
          const table = await readSmartTable(file);
          if (!current(key)) return;
          if (table !== null) {
            if (!table.length) throw new Error("No product records found in this workbook.");
            next.push(...table);
            names.push(...table.map(() => `${fileIndex + 1}. ${file.name}`));
            continue;
          }
          const document = await readCovloDocument(file, {
            progress: (text) => {
              if (current(key)) setBusy(text);
            },
            legacyDoc: (base64) =>
              readCovloLegacyDoc({ data: { ...documentScope, kind: "inventory", base64 } }),
          });
          if (!current(key)) return;
          let review = await startCovloDocument({
            data: {
              ...documentScope,
              kind: "inventory",
              name: document.name.slice(0, 120),
              fingerprint: document.fingerprint,
              chunks: document.chunks.length,
              sources: document.sourceCount,
            },
          });
          for (const [index, chunk] of document.chunks.entries()) {
            if (!current(key)) return;
            setBusy(`${file.name}: extracting section ${index + 1}/${document.chunks.length}`);
            review = await parse({
              data: { reviewId: review.id, expected: review.revision, index, ...chunk },
            });
          }
          if (!current(key)) return;
          if (review.chunks.some((chunk) => chunk.analysis.document_type !== "inventory")) {
            const findings = review.chunks
              .map((chunk) => chunk.analysis.summary)
              .filter(Boolean)
              .join(" · ");
            recommendations.push({ file, summary: findings });
            setRoutedDocuments([...recommendations]);
            continue;
          }
          const prepared = prepareInventoryImport(
            reviewProductRows(review),
            [],
            {},
            createInventorySkuAllocator(next),
          );
          if (!prepared.rows.length) {
            const reasons = review.chunks
              .flatMap((chunk) => [chunk.analysis.summary, ...chunk.analysis.warnings])
              .filter(Boolean)
              .slice(0, 3)
              .join(" · ");
            throw new Error(
              `No product records were extracted from this document.${reasons ? ` ${reasons}` : ""}`,
            );
          }
          evidence.push(
            ...prepared.evidence.map((change) => ({ ...change, row: change.row + next.length })),
          );
          next.push(...prepared.rows);
          names.push(...prepared.rows.map(() => `${fileIndex + 1}. ${file.name}`));
          advisoryNotes.push(...prepared.warnings);
        } catch (error) {
          if (
            /This document appears to be (inventory|prescription)/i.test(
              error instanceof Error ? error.message : "",
            )
          ) {
            recommendations.push({
              file,
              summary:
                error instanceof Error ? error.message : "Choose another document destination",
            });
            setRoutedDocuments([...recommendations]);
            continue;
          }
          failedFiles++;
          failures.push(
            `${file.name}: ${error instanceof Error ? error.message : "Extraction failed"}`,
          );
        }
      }
      if (!current(key)) return;
      setFileErrors(failures);
      if (!next.length) {
        setWarnings(advisoryNotes);
        if (recommendations.length) {
          setMessage(
            `Successfully classified ${recommendations.length} business document(s). Destination recommended: DataMap business document review. No inventory records were created.${failedFiles ? ` ${failedFiles} other file(s) failed processing.` : ""}`,
          );
          return;
        }
        throw new Error(
          failedFiles
            ? "The upload could not be prepared. Review the file errors below, then retry."
            : "No product records were extracted from the selected files. Nothing was imported.",
        );
      }
      if (next.length > 5000) throw new Error("Upload no more than 5,000 product rows at a time.");
      setSources(names);
      setRows(next);
      setChanges(evidence);
      await fix(next, evidence, names);
      if (current(key)) {
        setWarnings((previous) => [...new Set([...previous, ...advisoryNotes])]);
        setMessage(
          `Prepared ${next.length} rows. Nothing has been imported.${failedFiles ? ` ${failedFiles} file(s) could not be processed; review source notes.` : ""} Source notes and remaining checks are available below.`,
        );
      }
    } catch (error) {
      if (current(key))
        setMessage(error instanceof Error ? error.message : "Could not prepare the import.");
    } finally {
      if (preparing.current === key) preparing.current = null;
      if (current(key)) setBusy("");
    }
  };
  const edit = (index: number, column: string, value: string) => {
    version.current++;
    validation.current++;
    setValidating(true);
    setReviewed(false);
    const original = rows[index];
    if (!original) return;
    const edited = editCompletionRow(original, index, column, value, ownedCells.current);
    ownedCells.current = edited.owned;
    setRows((all) => all.map((row, i) => (i === index ? edited.row : row)));
    setCellHints((all) => all.map((hints, i) => (i === index ? {} : hints)));
    setChanges((all) => [
      ...all,
      {
        row: index + 2,
        field: column,
        original: original[column] ?? "",
        value,
        source: "User entry",
      },
    ]);
  };
  const selected = rows.filter((_, index) => !excluded.has(index));
  const rememberCurrent = async () => {
    const safeOperations = operations
      .filter((operation) => automatedColumns.has(operation.column))
      .slice(-12);
    if (!task.trim() && !safeOperations.length) return;
    await rememberTask({
      data: {
        pharmacyId: ws.id,
        branchId,
        task: task.trim(),
        operations: safeOperations,
        confirmed: true,
      },
    });
    await query.invalidateQueries({ queryKey: memoryKey });
  };
  const blocked = issues.some((issue) => issue.row < 2 || !excluded.has(issue.row - 2));
  const newCategories = newCategoryNames.filter((name) =>
    rows.some(
      (row, index) =>
        !excluded.has(index) && row["category_name"]?.trim().toLowerCase() === name.toLowerCase(),
    ),
  );
  const shown = rows
    .map((row, index) => ({ row, index }))
    .filter(
      ({ index }) =>
        filter === "all" ||
        (filter === "errors" && issues.some((issue) => issue.row === index + 2)) ||
        (filter === "changed" && changes.some((change) => change.row === index + 2)),
    );
  const finish = async () => {
    const key = scope.current;
    setBusy("Validating and importing…");
    try {
      const result = await commit({
        data: {
          ...context,
          rows: selected,
          confirmed: true,
          fileName: [...new Set(sources)].join(", ").slice(0, 120) || "Smart Import",
        },
      });
      if (!current(key)) return;
      if (result.status !== "completed") throw new Error(result.error ?? "No rows were saved.");
      try {
        if (draftKey) sessionStorage.removeItem(draftKey);
      } catch {
        /* A completed import must not be reported as failed because browser storage is unavailable. */
      }
      let memoryNote = "";
      if (learn && (task.trim() || operations.length)) {
        try {
          await rememberCurrent();
          memoryNote = " Approved task rules remembered.";
        } catch {
          memoryNote =
            " Import completed; task memory could not be saved. Do not repeat the import.";
        }
      }
      if (!current(key)) return;
      setMessage(
        `${result.successful_count} records imported. ${excluded.size} rows were excluded.${memoryNote}`,
      );
      setRows([]);
      ownedCells.current = {};
      setCellHints([]);
      setFiles([]);
      setChanges([]);
      setWarnings([]);
      setNewCategoryNames([]);
      setConfirm(false);
      setReviewed(false);
      await Promise.all([
        query.invalidateQueries({ queryKey: ["ws", ws.id] }),
        query.invalidateQueries({ queryKey: ["entry", ws.id] }),
        query.invalidateQueries({ queryKey: ["import-history", ws.id] }),
      ]);
    } catch (error) {
      if (current(key)) setMessage(error instanceof Error ? error.message : "Import failed.");
    } finally {
      if (current(key)) setBusy("");
    }
  };
  return (
    <section className="bi">
      {routedDocuments.map((document, index) => (
        <div key={index} className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm">
          <b>{document.file.name} · Successfully classified · Destination recommended</b>
          <p>{document.summary}</p>
          <button className={ghostBtn} onClick={() => setRoutedFile(document.file)}>
            Review in DataMap business canvas
          </button>
        </div>
      ))}
      {routedFile && (
        <Modal title="DataMap business document" contained onClose={() => setRoutedFile(null)}>
          <div className="min-h-0 overflow-auto p-4">
            <DataMapBusinessCanvas
              ws={{ ...ws, active_branch_id: branchId }}
              initialFile={routedFile}
            />
          </div>
        </Modal>
      )}
      <div>
        <h2>Smart Import</h2>
        <p>
          {autoPrepare
            ? "Upload or scan → automatic extraction → TMDA correction → review → approve inventory import."
            : "Upload or scan → extract → AI Fix → review → validate → approve import."}
        </p>
      </div>
      <div className="bi-task">
        <label htmlFor="smart-task">Task for this upload</label>
        <textarea
          id="smart-task"
          value={task}
          maxLength={1200}
          disabled={!!busy}
          rows={2}
          placeholder="Describe how this document should be corrected. The agent uses current cells, verified inventory and references."
          onChange={(event) => {
            setTask(event.target.value);
            setOperations([]);
            setReviewed(false);
          }}
        />
        <label>
          <input
            type="checkbox"
            checked={useMemory}
            disabled={!!busy}
            onChange={(event) => {
              setUseMemory(event.target.checked);
              setReviewed(false);
            }}
          />{" "}
          Use my remembered task rules for this business and branch
        </label>
        <details>
          <summary>Task memory ({memories.length})</summary>
          <p>
            Private to your account, business and branch. Approved rules are reused with current
            data; past uploads are not treated as current product facts.
          </p>
          {memoryError && <p>Memory is unavailable. Reconnect before saving task rules.</p>}
          {!memories.length && <p>No remembered tasks yet.</p>}
          {memories.map((memory) => (
            <div key={memory.id} className="bi-bar">
              <span>
                {memory.task ||
                  memory.operations
                    .map((operation) => `${operation.kind}: ${operation.column}`)
                    .join(", ")}
              </span>
              <button
                disabled={!!busy}
                onClick={() => {
                  const key = scope.current;
                  setBusy("Forgetting task rule…");
                  void forgetTask({ data: { pharmacyId: ws.id, branchId, id: memory.id } })
                    .then(() => query.invalidateQueries({ queryKey: memoryKey }))
                    .catch(() => {
                      if (current(key)) setMessage("Could not forget this rule. Try again.");
                    })
                    .finally(() => {
                      if (current(key)) setBusy("");
                    });
                }}
              >
                Forget rule
              </button>
            </div>
          ))}
        </details>
      </div>
      <label>
        Branch
        <select
          aria-label="Smart Import branch"
          value={branchId}
          disabled={!!busy}
          onChange={(event) => {
            setBranchId(event.target.value);
            setFiles([]);
            setMessage("");
          }}
        >
          <option value="">Select a branch</option>
          {branches
            .filter((branch) => branch.is_active)
            .map((branch) => (
              <option key={branch.id} value={branch.id}>
                {branch.name} ({branch.code})
              </option>
            ))}
        </select>
      </label>
      <label>
        Import operation
        <select
          aria-label="Smart Import operation"
          value={mode}
          disabled={!!busy}
          onChange={(event) => {
            const nextMode = event.target.value as SmartImportMode;
            setMode(nextMode);
            setReviewed(false);
            setConfirm(false);
            version.current++;
            void check(rows, nextMode);
          }}
        >
          <option value="receive">Create products and receive opening stock</option>
          <option value="catalogue">Create product catalogue only — no stock receipt</option>
        </select>
      </label>
      {mode === "catalogue" && (
        <p className="bi-msg bi-info">
          Source quantities, batches and expiry dates stay in this preview. This operation creates
          products without receiving stock. Receive stock later using verified batch and expiry
          details.
        </p>
      )}
      {!rows.length && (
        <div className="bi-source">
          <label className="bi-drop">
            <input
              aria-label="Smart Import files"
              type="file"
              multiple
              accept={DOCUMENT_ACCEPT}
              disabled={!branch || !!busy}
              onChange={(event) => {
                const selectedFiles = Array.from(event.target.files ?? []);
                setFiles((all) => (autoPrepare ? selectedFiles : [...all, ...selectedFiles]));
                if (selectedFiles.length) {
                  setMessage("");
                  setWarnings([]);
                  setFileErrors([]);
                }
                event.target.value = "";
                if (autoPrepare && selectedFiles.length) void load(selectedFiles);
              }}
            />
            <strong>PDF, images, Word, Excel, CSV and text</strong>
            {autoPrepare && (
              <small>
                AI reads the document and corrects verified medicine details from TMDA
                automatically. Originals stay in correction history.
              </small>
            )}
          </label>
          <button disabled={!branch || !!busy} onClick={() => setCamera(true)}>
            Scan pages with camera
          </button>
          <ul className="bi-files">
            {files.map((file, index) => (
              <li key={index}>
                {file.name}
                <button
                  disabled={!!busy}
                  onClick={() => setFiles((all) => all.filter((_, i) => i !== index))}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
          <button
            className="bi-primary"
            disabled={!branch || !files.length || !!busy}
            onClick={() => void load()}
          >
            Read and prepare data
          </button>
        </div>
      )}
      {camera && (
        <InventoryImportCamera
          onComplete={(scans) => {
            setFiles((all) => [...all, ...scans]);
            setCamera(false);
            if (autoPrepare && scans.length) void load(scans);
          }}
          onClose={() => setCamera(false)}
          onCapture={(file) => {
            setFiles((all) => [...all, file]);
            setCamera(false);
            if (autoPrepare) void load([file]);
          }}
        />
      )}
      {!!rows.length && (
        <>
          <div className="bi-bar">
            <button
              disabled={!!busy}
              onClick={() => {
                setBusy("AI Fix…");
                void fix(rows, changes)
                  .catch((error) =>
                    setMessage(error instanceof Error ? error.message : "AI Fix failed."),
                  )
                  .finally(() => {
                    if (mounted.current) setBusy("");
                  });
              }}
            >
              AI Fix &amp; Autofill
            </button>
            <button disabled={!!busy} onClick={() => void check(rows)}>
              Validate
            </button>
            <select
              aria-label="Smart Import row filter"
              value={filter}
              onChange={(event) => {
                setFilter(event.target.value);
                setPage(0);
              }}
            >
              <option value="all">All {rows.length}</option>
              <option value="errors">Validation issues</option>
              <option value="changed">Completed values</option>
            </select>
            <span className="bi-legend">
              <i className="bi-ai" />
              Completed
              <i className="bi-err" />
              Needs correction
            </span>
          </div>
          <p>
            Supplied values, including zero, are preserved. Missing Brand and Generic Name copy
            Name; batch defaults to branch code plus year; expiry defaults to three years from
            import (MM/DD/YYYY); Supplier defaults to the business name. Generated batch codes and
            expiry dates are defaults—verify the package before receiving stock. A business stock
            source without a supplier record is retained in product notes. Generated barcodes are
            internal store identifiers.
          </p>
          <SmartImportFillTools
            rows={rows}
            sources={sources}
            excluded={excluded}
            busy={!!busy}
            onApply={(next, evidence, operation) => {
              for (const change of evidence)
                delete ownedCells.current[cellKey(change.row - 2, change.field)];
              setCellHints([]);
              version.current++;
              setRows(next);
              setChanges((previous) => [...previous, ...evidence]);
              setReviewed(false);
              if (operation && automatedColumns.has(operation.column))
                setOperations((previous) => [...previous, operation].slice(-12));
              else if (!operation) setOperations([]);
              void check(next);
            }}
          />
          {rows.some(
            (row, index) => !excluded.has(index) && !row["is_prescription_required"]?.trim(),
          ) && (
            <div className="bi-msg bi-info">
              <p>
                Prescription status is unknown for some products. Verify each item, or apply a
                temporary restriction until a pharmacist reviews it. This restriction is your store
                policy, not a claim about the medicine’s legal classification.
              </p>
              <button
                disabled={!!busy}
                onClick={() => {
                  const evidence: SmartChange[] = [];
                  const next = rows.map((row, index) => {
                    if (excluded.has(index) || row["is_prescription_required"]?.trim()) return row;
                    evidence.push({
                      row: index + 2,
                      field: "is_prescription_required",
                      original: "",
                      value: "true",
                      source:
                        "User applied temporary prescription restriction pending pharmacist verification; not verified legal classification",
                    });
                    return {
                      ...row,
                      is_prescription_required: "true",
                      description: [
                        row["description"],
                        "Temporary store prescription restriction pending pharmacist verification; legal classification unverified.",
                      ]
                        .filter(Boolean)
                        .join("\n"),
                    };
                  });
                  version.current++;
                  setRows(next);
                  setChanges((previous) => [...previous, ...evidence]);
                  setReviewed(false);
                  void check(next);
                }}
              >
                Restrict unknown items pending pharmacist review
              </button>
            </div>
          )}
          <div className="bi-scroll">
            <table>
              <thead>
                <tr>
                  <th>Include</th>
                  {SMART_COLUMNS.map((column) => (
                    <th key={column}>{column}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shown.slice(page * 100, (page + 1) * 100).map(({ row, index }) => (
                  <tr key={index}>
                    <td>
                      <input
                        aria-label={`Include row ${index + 1}`}
                        type="checkbox"
                        checked={!excluded.has(index)}
                        disabled={!!busy}
                        onChange={(event) => {
                          setReviewed(false);
                          setExcluded((all) => {
                            const next = new Set(all);
                            if (event.target.checked) next.delete(index);
                            else next.add(index);
                            return next;
                          });
                        }}
                      />
                      {index + 1}
                    </td>
                    {SMART_COLUMNS.map((column) => {
                      const error = issues
                          .filter((issue) => issue.row === index + 2 && issue.column === column)
                          .map((issue) => issue.reason)
                          .join(" "),
                        change = [...changes]
                          .reverse()
                          .find((change) => change.row === index + 2 && change.field === column);
                      const hint = cellHints[index]?.[column] ?? unavailableCell(column);
                      const blank = !hasCellValue(row[column]);
                      const cellText = busy
                        ? "Checking verified references�"
                        : hint.kind === "suggested"
                          ? `Suggested: ${hint.candidates.join(" or ")}`
                          : hint.reason;
                      return (
                        <td
                          key={column}
                          className={error ? "bi-err" : change ? "bi-ai" : ""}
                          title={[error, hint.source, hint.reason, change?.source || sources[index]]
                            .filter(Boolean)
                            .join(" � ")}
                        >
                          {column === "expiry_date" ? (
                            <SmartImportDateInput
                              id={`smart-cell-${index + 1}-${column}`}
                              label={`Smart row ${index + 1} ${column}`}
                              value={row[column] ?? ""}
                              disabled={!!busy}
                              onChange={(value) => edit(index, column, value)}
                            />
                          ) : ["is_active", "is_prescription_required"].includes(column) ? (
                            <select
                              id={`smart-cell-${index + 1}-${column}`}
                              aria-label={`Smart row ${index + 1} ${column}`}
                              disabled={!!busy}
                              value={row[column] ?? ""}
                              onChange={(event) => {
                                edit(index, column, event.target.value);
                              }}
                            >
                              <option value="">{cellText}</option>
                              <option value="true">Yes</option>
                              <option value="false">No</option>
                            </select>
                          ) : (
                            <input
                              id={`smart-cell-${index + 1}-${column}`}
                              aria-label={`Smart row ${index + 1} ${column}`}
                              disabled={!!busy}
                              readOnly={column === "branch_code"}
                              value={row[column] ?? ""}
                              placeholder={cellText}
                              className={hint.kind === "suggested" ? "bi-cell-suggestion" : ""}
                              onChange={(event) => edit(index, column, event.target.value)}
                            />
                          )}
                          {blank && column === "expiry_date" && (
                            <small className="bi-cell-reason">{cellText}</small>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="bi-bar">
            <button disabled={!page} onClick={() => setPage((value) => value - 1)}>
              Previous
            </button>
            <span>
              {page + 1} / {Math.max(1, Math.ceil(shown.length / 100))}
            </span>
            <button
              disabled={(page + 1) * 100 >= shown.length}
              onClick={() => setPage((value) => value + 1)}
            >
              Next
            </button>
            <span>{issues.length} validation issues</span>
          </div>
          <details>
            <summary>Original values, correction history and optional reference notes</summary>
            {!!warnings.length && (
              <p className="text-sm text-slate-500">
                TMDA and reference notes are advisory. Supplied values are preserved, and these
                notes do not block import when required data checks pass.
              </p>
            )}
            {warnings.map((warning, index) => (
              <p key={`note-${index}`}>{warning}</p>
            ))}
            {changes.map((change, index) => (
              <p key={index}>
                Row {change.row - 1} · {change.field}: {change.original || "(empty)"} →{" "}
                {change.value} · {change.source}
              </p>
            ))}
            {issues.map((issue, index) => (
              <p key={`issue-${index}`}>
                Row {issue.row - 1} · {issue.column}: {issue.reason}
              </p>
            ))}
          </details>
          {!!newCategories.length && (
            <p className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm">
              New categories will be created with your confirmed import: {newCategories.join(", ")}.
              Category creation requires your existing product editing permission.
            </p>
          )}
          <SmartImportReadiness
            rows={rows}
            scope={scope.current}
            mode={mode}
            issues={issues}
            excluded={excluded}
            busy={!!busy}
            validating={validating}
            reviewed={reviewed}
            onValidate={() => void check(rows)}
            onFocus={(index, column) => {
              setFilter("all");
              setPage(Math.floor(index / 100));
              requestAnimationFrame(() => {
                const field = document.getElementById(`smart-cell-${index + 1}-${column}`);
                field?.focus();
                field?.scrollIntoView({ block: "center", inline: "center", behavior: "smooth" });
              });
            }}
          />
          <label>
            <input
              type="checkbox"
              checked={reviewed}
              disabled={!!busy}
              onChange={(event) => setReviewed(event.target.checked)}
            />
            I verified the selected rows, original document values and suggested corrections.
          </label>
          <label>
            <input
              type="checkbox"
              checked={learn}
              disabled={!!busy}
              onChange={(event) => setLearn(event.target.checked)}
            />{" "}
            Remember reviewed task rules after successful import
          </label>
          <div className="bi-bar">
            <button
              disabled={
                !!busy ||
                !reviewed ||
                !user?.id ||
                (!task.trim() &&
                  !operations.some((operation) => automatedColumns.has(operation.column)))
              }
              onClick={() => {
                const key = scope.current;
                setBusy("Remembering reviewed task…");
                void rememberCurrent()
                  .then(() => {
                    if (current(key))
                      setMessage("Reviewed task rules remembered. No inventory was imported.");
                  })
                  .catch((error) => {
                    if (current(key))
                      setMessage(
                        error instanceof Error ? error.message : "Could not remember task.",
                      );
                  })
                  .finally(() => {
                    if (current(key)) setBusy("");
                  });
              }}
            >
              Remember reviewed task
            </button>
            <button
              className="bi-primary"
              disabled={!!busy || validating || blocked || !selected.length || !reviewed}
              onClick={() => setConfirm(true)}
            >
              Import {selected.length} selected products
            </button>
            <button
              disabled={!!busy}
              onClick={() => {
                try {
                  if (draftKey) sessionStorage.removeItem(draftKey);
                } catch {
                  /* The in-memory draft can still be cleared. */
                }
                setRows([]);
                ownedCells.current = {};
                setCellHints([]);
                setChanges([]);
                setIssues([]);
                setReviewed(false);
                setWarnings([]);
                setFileErrors([]);
                setSources([]);
                setExcluded(new Set());
                setPage(0);
                setFilter("all");
                setFiles([]);
                setOperations([]);
                setMessage("");
                version.current++;
                validation.current++;
                setValidating(false);
              }}
            >
              Start over
            </button>
          </div>
        </>
      )}
      {(busy || validating) && <p role="status">{busy || "Validating…"}</p>}
      {message && (
        <p role="status" className="bi-msg bi-info">
          {message}
        </p>
      )}
      {fileErrors.length > 0 && (
        <div role="alert" className="bi-msg bi-error">
          <strong>File errors</strong>
          <ul>
            {fileErrors.map((warning, index) => (
              <li key={index}>{warning}</li>
            ))}
          </ul>
        </div>
      )}
      {confirm && (
        <Modal
          title="Approve inventory import"
          contained
          onClose={() => {
            if (!busy) setConfirm(false);
          }}
        >
          <p>
            Import {selected.length} selected records into {branch?.name}? The server checks every
            value again and saves the approved records transactionally.
          </p>
          <p>
            {mode === "catalogue"
              ? "Catalogue only: no opening stock will be received. Source receipt details will be retained in product notes for follow-up."
              : "Opening stock will be received using the reviewed quantities, batches and expiry dates."}
          </p>
          <div className="flex gap-2 p-3">
            <button className={ghostBtn} disabled={!!busy} onClick={() => setConfirm(false)}>
              Cancel
            </button>
            <button
              className={primaryBtn}
              disabled={!!busy || validating || !reviewed || blocked}
              onClick={() => void finish()}
            >
              Confirm import
            </button>
          </div>
        </Modal>
      )}
    </section>
  );
}
