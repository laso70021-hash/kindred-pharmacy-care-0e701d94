import { useState } from "react";
import { DeliveryTrackingService } from "@/lib/pharmacy-service";
import { Field, Modal, inputCls, primaryBtn, ghostBtn, errorText } from "./ws-ui";
export function DeliveryTrackingSettings({
  job,
  onClose,
  onSaved,
  isOwner,
}: {
  job: {
    id: string;
    tracking_number: string;
    estimated_arrival_at?: string | null;
    vehicle_kind?: string | null;
    vehicle_registration?: string | null;
    rider_id?: string | null;
    pickup_lat?: number | null;
    pickup_lng?: number | null;
    dropoff_lat?: number | null;
    dropoff_lng?: number | null;
  };
  onClose: () => void;
  onSaved: () => void;
  isOwner: boolean;
}) {
  const [eta, setEta] = useState(() =>
      job.estimated_arrival_at
        ? new Date(
            new Date(job.estimated_arrival_at).getTime() - new Date().getTimezoneOffset() * 60000,
          )
            .toISOString()
            .slice(0, 16)
        : "",
    ),
    [vehicle, setVehicle] = useState(job.vehicle_kind ?? ""),
    [registration, setRegistration] = useState(job.vehicle_registration ?? ""),
    [phone, setPhone] = useState(""),
    [verified, setVerified] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [coordinates, setCoordinates] = useState({
    pickup_lat: job.pickup_lat?.toString() ?? "",
    pickup_lng: job.pickup_lng?.toString() ?? "",
    dropoff_lat: job.dropoff_lat?.toString() ?? "",
    dropoff_lng: job.dropoff_lng?.toString() ?? "",
  });
  return (
    <Modal
      contained
      title={"Tracking details · " + job.tracking_number}
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <form
        className="flex min-h-0 flex-1 flex-col"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError("");
          try {
            await DeliveryTrackingService.configure(
              job.id,
              eta ? new Date(eta).toISOString() : null,
              vehicle,
              registration,
              verified ? phone : null,
              Object.fromEntries(
                Object.entries(coordinates).map(([key, value]) => [
                  key,
                  value === "" ? null : Number(value),
                ]),
              ) as {
                pickup_lat: number | null;
                pickup_lng: number | null;
                dropoff_lat: number | null;
                dropoff_lng: number | null;
              },
            );
            onSaved();
            onClose();
          } catch (e) {
            setError(errorText(e));
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          <Field label="Estimated arrival (local time)">
            <input
              className={inputCls}
              type="datetime-local"
              value={eta}
              onChange={(e) => setEta(e.target.value)}
            />
          </Field>
          <Field label="Assigned vehicle">
            <select
              className={inputCls}
              value={vehicle}
              onChange={(e) => setVehicle(e.target.value)}
            >
              <option value="">Not recorded</option>
              {["motorcycle", "bicycle", "car", "van", "truck"].map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Vehicle registration">
            <input
              className={inputCls}
              maxLength={80}
              value={registration}
              onChange={(e) => setRegistration(e.target.value)}
            />
          </Field>
          <fieldset>
            <legend className="font-bold text-sm">Shipment map locations</legend>
            <p className="text-xs text-slate-500 mb-3">
              Enter confirmed coordinates for the actual pickup and delivery address. Leave unknown
              locations blank.
            </p>
            <div className="grid grid-cols-2 gap-3">
              {Object.entries(coordinates).map(([key, value]) => (
                <Field
                  key={key}
                  label={key
                    .replace("_", " ")
                    .replace("lat", "latitude")
                    .replace("lng", "longitude")}
                >
                  <input
                    className={inputCls}
                    type="number"
                    step="any"
                    min={key.endsWith("lat") ? -90 : -180}
                    max={key.endsWith("lat") ? 90 : 180}
                    value={value}
                    onChange={(e) => setCoordinates({ ...coordinates, [key]: e.target.value })}
                  />
                </Field>
              ))}
            </div>
          </fieldset>
          {isOwner && job.rider_id && (
            <fieldset className="space-y-3">
              <legend className="font-bold text-sm">Verify assigned rider contact</legend>
              <p className="text-xs text-slate-500">
                Confirm this number with the assigned rider before saving. It will be labelled
                business owner verified, not SMS verified.
              </p>
              <Field label="Rider telephone (international format)">
                <input
                  className={inputCls}
                  type="tel"
                  pattern="\+[1-9][0-9]{7,14}"
                  placeholder="+255…"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </Field>
              <label className="flex gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={verified}
                  onChange={(e) => setVerified(e.target.checked)}
                />{" "}
                I verified this number with the assigned rider
              </label>
            </fieldset>
          )}
          {error && (
            <p role="alert" className="text-sm text-red-700">
              {error}
            </p>
          )}
        </div>
        <footer className="shrink-0 flex justify-end gap-2 p-4 border-t border-slate-200">
          <button type="button" className={ghostBtn} onClick={onClose}>
            Cancel
          </button>
          <button
            className={primaryBtn}
            disabled={busy || (verified && !/^\+[1-9]\d{7,14}$/.test(phone))}
          >
            {busy ? "Saving…" : "Save tracking details"}
          </button>
        </footer>
      </form>
    </Modal>
  );
}
