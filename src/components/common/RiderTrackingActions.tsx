import { useEffect, useRef, useState } from "react";
import { cloudhike } from "@/lib/cloudhike-browser-client";
import { DELIVERY_STAGES, deliveryProgress } from "@/lib/delivery-status";
import type { TrackingShipment, TrackingDetails } from "@/lib/delivery-tracking";
export function RiderTrackingActions({
  shipment,
  details,
  onRefresh,
}: {
  shipment: TrackingShipment;
  details: TrackingDetails;
  onRefresh: () => void;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [sharing, setSharing] = useState(false),
    [name, setName] = useState(""),
    [signed, setSigned] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null),
    drawing = useRef(false);
  const index = deliveryProgress(shipment.status, shipment.carrier_status),
    next = DELIVERY_STAGES[index + 1];
  const closed = ["delivered", "cancelled", "failed", "returned"].includes(shipment.status);
  useEffect(() => {
    if (!sharing || closed) return;
    let last = 0;
    let active = true;
    const watch = navigator.geolocation.watchPosition(
      (pos) => {
        if (!active || Date.now() - last < 10000) return;
        last = Date.now();
        void cloudhike
          .rpc("ping_delivery_location", {
            _job: shipment.id,
            _lat: pos.coords.latitude,
            _lng: pos.coords.longitude,
          })
          .then(({ error }) => {
            if (error && active) {
              setError(error.message);
              setSharing(false);
            }
          });
      },
      () => {
        if (active) {
          setError("Location sharing unavailable. Check your location permission.");
          setSharing(false);
        }
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 },
    );
    return () => {
      active = false;
      navigator.geolocation.clearWatch(watch);
    };
  }, [sharing, closed, shipment.id]);
  const run = async (fn: () => PromiseLike<{ error: { message: string } | null }>) => {
    setBusy(true);
    setError("");
    try {
      const { error } = await fn();
      if (error) throw Error(error.message);
      onRefresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Update failed");
    } finally {
      setBusy(false);
    }
  };
  if (closed) return null;
  const atPickup = index === 1 && !details.pickup_arrived_at;
  return (
    <section className="dt-card">
      <h2>Rider controls</h2>
      <p>
        Only your assigned shipment can be updated. Location sharing stops when you leave this page
        or close the delivery.
      </p>
      <div className="dt-actions">
        <button
          disabled={typeof navigator === "undefined" || !navigator.geolocation}
          onClick={() => setSharing(!sharing)}
        >
          {sharing ? "Stop location sharing" : "Share live location"}
        </button>
        {atPickup ? (
          <button
            disabled={busy}
            onClick={() =>
              void run(() =>
                cloudhike.rpc("arrive_delivery_pickup", {
                  _job: shipment.id,
                  _lat: null as unknown as number,
                  _lng: null as unknown as number,
                }),
              )
            }
          >
            Arrived at pickup
          </button>
        ) : (
          next &&
          next[0] !== "delivered" && (
            <button
              className="dt-primary"
              disabled={busy}
              onClick={() =>
                void run(() =>
                  cloudhike.rpc("advance_delivery_tracking_stage", {
                    _job: shipment.id,
                    _stage: next[0],
                    _recipient: "",
                    _signature: "",
                  }),
                )
              }
            >
              {next[1]}
            </button>
          )
        )}
      </div>
      {next?.[0] === "delivered" && (
        <div className="space-y-3 mt-4">
          <label>
            Recipient name
            <input
              className="w-full border rounded-lg p-3"
              maxLength={200}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label>
            Recipient signature
            <canvas
              aria-label="Recipient signature"
              ref={canvas}
              width={480}
              height={180}
              style={{
                width: "100%",
                height: 150,
                touchAction: "none",
                border: "1px solid #cedbd3",
                borderRadius: 8,
              }}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                const rect = e.currentTarget.getBoundingClientRect(),
                  ctx = e.currentTarget.getContext("2d");
                ctx?.beginPath();
                ctx?.moveTo(
                  ((e.clientX - rect.left) * 480) / rect.width,
                  ((e.clientY - rect.top) * 180) / rect.height,
                );
                drawing.current = true;
              }}
              onPointerMove={(e) => {
                if (!drawing.current) return;
                const rect = e.currentTarget.getBoundingClientRect(),
                  ctx = e.currentTarget.getContext("2d");
                if (ctx) {
                  ctx.lineWidth = 2;
                  ctx.lineTo(
                    ((e.clientX - rect.left) * 480) / rect.width,
                    ((e.clientY - rect.top) * 180) / rect.height,
                  );
                  ctx.stroke();
                  setSigned(true);
                }
              }}
              onPointerUp={() => {
                drawing.current = false;
              }}
              onPointerCancel={() => {
                drawing.current = false;
              }}
            />
          </label>
          <div className="dt-actions">
            <button
              onClick={() => {
                canvas.current?.getContext("2d")?.clearRect(0, 0, 480, 180);
                setSigned(false);
              }}
            >
              Clear signature
            </button>
            <button
              className="dt-primary"
              disabled={busy || !signed || !name.trim()}
              onClick={() =>
                void run(() =>
                  cloudhike.rpc("advance_delivery_tracking_stage", {
                    _job: shipment.id,
                    _stage: "delivered",
                    _recipient: name.trim(),
                    _signature: canvas.current?.toDataURL("image/png") ?? "",
                  }),
                )
              }
            >
              Confirm delivered
            </button>
          </div>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
