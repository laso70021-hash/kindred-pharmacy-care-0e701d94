import { useEffect, useRef, useState } from "react";
import { Modal, errorText, ghostBtn, primaryBtn } from "./ws-ui";

export function SupplierBarcodeScanner({
  onScan,
  onClose,
}: {
  onScan: (code: string) => void;
  onClose: () => void;
}) {
  const video = useRef<HTMLVideoElement>(null),
    controls = useRef<{ stop: () => void } | null>(null),
    stopped = useRef(false),
    handled = useRef(false);
  const [busy, setBusy] = useState(false),
    [running, setRunning] = useState(false),
    [error, setError] = useState("");
  useEffect(() => {
    stopped.current = false;
    return () => {
      stopped.current = true;
      controls.current?.stop();
      const stream = video.current?.srcObject;
      if (typeof MediaStream !== "undefined" && stream instanceof MediaStream)
        stream.getTracks().forEach((track) => track.stop());
    };
  }, []);
  const start = async () => {
    setBusy(true);
    setError("");
    try {
      const { BrowserMultiFormatReader } = await import("@zxing/browser");
      if (stopped.current || !video.current) return;
      const reader = new BrowserMultiFormatReader();
      const scanner = await reader.decodeFromVideoDevice(
        undefined,
        video.current,
        (result, _error, scannerControls) => {
          if (result && !handled.current && !stopped.current) {
            handled.current = true;
            scannerControls.stop();
            onScan(result.getText());
          }
        },
      );
      if (stopped.current) scanner.stop();
      else {
        controls.current = scanner;
        setRunning(true);
      }
    } catch (e) {
      setError(errorText(e));
    } finally {
      if (!stopped.current) setBusy(false);
    }
  };
  return (
    <Modal title="Scan product barcode" contained onClose={onClose}>
      <div className="p-5 overflow-auto min-h-0 space-y-3">
        <p className="text-sm">
          Point the camera at the product barcode. A USB scanner can also enter its barcode in the
          product search box; press Enter to add the matching product.
        </p>
        <video
          ref={video}
          autoPlay
          muted
          playsInline
          className="w-full max-h-80 bg-slate-950 rounded-xl"
          aria-label="Barcode camera preview"
        />
        {error && (
          <p role="alert" className="text-red-700">
            {error}
          </p>
        )}
      </div>
      <div className="shrink-0 border-t p-4 flex gap-2 justify-end">
        <button className={ghostBtn} onClick={onClose}>
          Close
        </button>
        <button className={primaryBtn} disabled={busy || running} onClick={() => void start()}>
          {busy ? "Starting camera…" : running ? "Scanning…" : "Start camera"}
        </button>
      </div>
    </Modal>
  );
}
