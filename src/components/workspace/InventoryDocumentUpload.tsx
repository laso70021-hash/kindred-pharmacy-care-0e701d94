import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { readCovloDocument, DOCUMENT_ACCEPT } from "@/lib/covlo-document-reader";
import { reviewProductRows, type ProductProposal } from "@/lib/covlo-documents";
import type { Workspace } from "@/lib/pharmacy-types";
import { InventoryImportCamera } from "./InventoryImportCamera";
import { DataMapBusinessCanvas } from './DataMapBusinessCanvas';
import { Modal } from './ws-ui';

export function InventoryDocumentUpload({
  ws,
  branchId,
  disabled,
  onPrepared,
  onBusy,
}: {
  ws: Workspace;
  branchId: string;
  disabled: boolean;
  onPrepared: (rows: ProductProposal[], file: File, reviewId: string) => Promise<void>;
  onBusy: (busy: boolean) => void;
}) {
  const [camera, setCamera] = useState(false),
    [busy, setBusy] = useState(false),
    [progress, setProgress] = useState(""),
    [error, setError] = useState("");
  const [recommendation,setRecommendation]=useState<{file:File;summary:string}|null>(null),[routing,setRouting]=useState(false);
  const alive = useRef(true),
    scope = useRef(`${ws.id}:${branchId}`),
    running = useRef(false);
  scope.current = `${ws.id}:${branchId}`;
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const load = async (file: File) => {
    if (disabled || running.current || !branchId) return;
    const current = scope.current,
      valid = () => alive.current && scope.current === current;
    running.current = true;
    setBusy(true);
    onBusy(true);
    setError("");
    setRecommendation(null);
    setProgress("Reading document…");
    try {
      const { readCovloLegacyDoc, startCovloDocument, analyzeCovloDocumentSection } =
        await import("@/lib/covlo-document.functions");
      const doc = await readCovloDocument(file, {
        progress: (message) => {
          if (valid()) setProgress(message);
        },
        legacyDoc: (base64) =>
          readCovloLegacyDoc({ data: { pharmacyId: ws.id, branchId, kind: "inventory", base64 } }),
      });
      if (!valid()) return;
      let review = await startCovloDocument({
        data: {
          pharmacyId: ws.id,
          branchId,
          kind: "inventory",
          name: doc.name.slice(0, 120),
          fingerprint: doc.fingerprint,
          chunks: doc.chunks.length,
          sources: doc.sourceCount,
        },
      });
      for (const [index, chunk] of doc.chunks.entries()) {
        if (!valid()) return;
        setProgress(`AI extraction: section ${index + 1} of ${doc.chunks.length}`);
        review = await analyzeCovloDocumentSection({
          data: { reviewId: review.id, expected: review.revision, index, ...chunk },
        });
      }
      if (!valid()) return;
      if (review.chunks.some((c) => c.analysis.document_type !== "inventory")) {
        setRecommendation({file,summary:review.chunks.map(c=>c.analysis.summary).join(' · ')});
        setProgress('Successfully classified · Destination recommended: DataMap business document review. No inventory changes.');
        return;
      }
      const rows = reviewProductRows(review);
      if (!rows.length)
        throw new Error(
          "No inventory product rows were found. Upload a product list or a clearer photo.",
        );
      setProgress("Completing verified fields and validating inventory data…");
      await onPrepared(rows, file, review.id);
      if (valid())
        setProgress(
          `${rows.length} rows extracted into the inventory datasheet. Review before importing.`,
        );
    } catch (e) {
      if (valid()) {
        if(/This document appears to be (inventory|prescription)/i.test(e instanceof Error?e.message:'')){
          setRecommendation({file,summary:e instanceof Error?e.message:'Valid document requires another destination'});
          setProgress('Successfully classified · Destination recommended: DataMap document review. No inventory changes.');
          return;
        }
        setError(
          e instanceof Error ? e.message : "Document extraction failed. Nothing was imported.",
        );
        setProgress("");
      }
    } finally {
      running.current = false;
      if (alive.current) {
        setBusy(false);
        onBusy(false);
      }
    }
  };
  return (
    <section className="space-y-3 rounded-lg border border-border p-4">
      <h2 className="font-semibold">Extract inventory from a document</h2>
      <p className="text-sm text-muted-foreground">
        Upload a PDF, image or Word document, or scan with your camera. AI extracts rows into the
        inventory datasheet; nothing is imported automatically.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <input
          aria-label="Upload inventory PDF or image"
          type="file"
          accept={DOCUMENT_ACCEPT}
          disabled={disabled || busy}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void load(file);
          }}
        />
        <Button variant="outline" disabled={disabled || busy} onClick={() => setCamera(true)}>
          Scan with camera
        </Button>
      </div>
      {progress && (
        <p role="status" className="text-sm">
          {progress}
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {recommendation&&<div className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm"><b>Valid business document · inventory import does not apply</b><p>{recommendation.summary}</p><Button variant="outline" onClick={()=>setRouting(true)}>Review and route in DataMap</Button></div>}
      {routing&&recommendation&&<Modal title="DataMap document review" contained onClose={()=>setRouting(false)}><div className="min-h-0 overflow-auto p-4"><DataMapBusinessCanvas key={`${ws.id}:${branchId}`} ws={{...ws,active_branch_id:branchId}} initialFile={recommendation.file}/></div></Modal>}
      {camera && (
        <InventoryImportCamera
          onClose={() => setCamera(false)}
          onCapture={(file) => {
            setCamera(false);
            void load(file);
          }}
        />
      )}
    </section>
  );
}
