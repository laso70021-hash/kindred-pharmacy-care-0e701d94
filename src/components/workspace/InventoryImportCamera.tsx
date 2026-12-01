import { useEffect, useRef, useState } from "react";
import { cameraAccessMessage, cameraPolicyAllowed } from "@/lib/camera-access";
import { Button } from "@/components/ui/button";
import { Modal } from "./ws-ui";

export function InventoryImportCamera({
  onCapture,
  onClose,
  onComplete,
}: {
  onCapture: (file: File) => void;
  onClose: () => void;
  onComplete?: (files: File[]) => void;
}) {
  const video = useRef<HTMLVideoElement>(null),
    stream = useRef<MediaStream | null>(null),
    active = useRef(true);
  const [ready, setReady] = useState(false),
    [error, setError] = useState(""),
    [starting, setStarting] = useState(false);
  const [shots, setShots] = useState<File[]>([]),
    [capturing, setCapturing] = useState(false);
  const stop = () => {
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
  };
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      stop();
    };
  }, []);
  const start = async () => {
    setStarting(true);
    setError("");
    stop();
    setReady(false);
    try {
      if (
        !window.isSecureContext ||
        !cameraPolicyAllowed() ||
        !navigator.mediaDevices?.getUserMedia
      )
        throw new Error("Camera unavailable");
      const media = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      if (!active.current) {
        media.getTracks().forEach((t) => t.stop());
        return;
      }
      stream.current = media;
      if (video.current) {
        video.current.srcObject = media;
        await video.current.play();
      }
    } catch (e) {
      stop();
      if (active.current)
        setError(cameraAccessMessage(e, window.isSecureContext, cameraPolicyAllowed()));
    } finally {
      if (active.current) setStarting(false);
    }
  };
  const capture = () => {
    const element = video.current;
    if (!ready || !element?.videoWidth || capturing) return;
    setCapturing(true);
    const canvas = document.createElement("canvas");
    const ratio = Math.min(1, 2400 / Math.max(element.videoWidth, element.videoHeight));
    canvas.width = Math.round(element.videoWidth * ratio);
    canvas.height = Math.round(element.videoHeight * ratio);
    canvas.getContext("2d")?.drawImage(element, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (blob && active.current) {
          const file = new File([blob], `inventory-scan-${Date.now()}.jpg`, { type: "image/jpeg" });
          if (onComplete) setShots((all) => [...all, file]);
          else {
            stop();
            setReady(false);
            onCapture(file);
          }
        }
        if (active.current) setCapturing(false);
      },
      "image/jpeg",
      0.92,
    );
  };
  return (
    <Modal
      title="Scan inventory document"
      contained
      onClose={() => {
        stop();
        onClose();
      }}
    >
      <div className="min-h-0 overflow-y-auto space-y-3 p-3">
        <p className="text-sm">
          Point the camera at a clear, well-lit document. Keep the full page inside the frame.
        </p>
        <video
          ref={video}
          aria-label="Inventory document camera preview"
          playsInline
          muted
          className="max-h-[55dvh] w-full rounded-lg bg-slate-950"
          onLoadedData={() => setReady(true)}
        />
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <label className="block text-sm">
          Take or choose a photo
          <input
            aria-label="Take inventory document photo"
            type="file"
            accept="image/*"
            capture="environment"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                if (onComplete) setShots((all) => [...all, file]);
                else {
                  stop();
                  setReady(false);
                  onCapture(file);
                }
              }
            }}
          />
        </label>
      </div>
      <div className="flex shrink-0 gap-2 border-t p-3">
        <Button variant="outline" disabled={starting} onClick={() => void start()}>
          {starting ? "Starting camera…" : "Start camera"}
        </Button>
        <Button disabled={!ready || capturing || shots.length >= 50} onClick={capture}>
          {onComplete ? `Capture page ${shots.length + 1}` : "Capture document"}
        </Button>
        {onComplete && (
          <Button
            disabled={!shots.length || capturing}
            onClick={() => {
              stop();
              onComplete(shots);
            }}
          >
            Use {shots.length} scanned pages
          </Button>
        )}
      </div>
    </Modal>
  );
}
