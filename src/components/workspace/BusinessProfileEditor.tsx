import { useState } from "react";
import { MapPin } from "lucide-react";
import { ENTRY_MODELS, blankEntry, validateEntries, type EntryRow } from "@/lib/entry-model";
import { PROFILE_GROUPS, safeBusinessUrl } from "@/lib/business-profile";
import { Field, Modal, cardCls, errorText, ghostBtn, inputCls, primaryBtn } from "./ws-ui";

function mapUrl(row: EntryRow) {
  const lat = row["latitude"]?.trim(),
    lon = row["longitude"]?.trim();
  return lat &&
    lon &&
    Number.isFinite(Number(lat)) &&
    Number.isFinite(Number(lon)) &&
    Math.abs(Number(lat)) <= 90 &&
    Math.abs(Number(lon)) <= 180
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${lat},${lon}`)}`
    : null;
}
export function BusinessProfileDetails({ record }: { record: EntryRow }) {
  return (
    <div className="space-y-4">
      {PROFILE_GROUPS.map((group) => (
        <section key={group.title} className={`${cardCls} p-5 space-y-4`}>
          <h3 className="font-bold">{group.title}</h3>
          <dl className="grid sm:grid-cols-2 gap-4">
            {group.keys.map((key) => {
              const value = record[key] ?? "";
              const link = ["website", "instagram", "facebook"].includes(key)
                ? safeBusinessUrl(value)
                : key === "whatsapp" && /^\+[1-9]\d{7,14}$/.test(value)
                  ? `https://wa.me/${value.slice(1)}`
                  : null;
              return (
                <div key={key}>
                  <dt className="text-xs font-bold text-slate-500 mb-1">
                    {ENTRY_MODELS.settings.fields.find((f) => f.key === key)?.label}
                  </dt>
                  <dd className="text-sm break-words">
                    {link ? (
                      <a
                        href={link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-blue-600 underline"
                      >
                        {value}
                      </a>
                    ) : (
                      value || "Not provided"
                    )}
                  </dd>
                </div>
              );
            })}
          </dl>
          {group.title === "Location & Delivery Details" && mapUrl(record) && (
            <a
              href={mapUrl(record)!}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 text-sm font-bold text-blue-600"
            >
              <MapPin className="w-4 h-4" />
              View shop location on map
            </a>
          )}
        </section>
      ))}
    </div>
  );
}
export function BusinessProfileEditor({
  initial,
  onSave,
  onClose,
}: {
  initial?: EntryRow | undefined;
  onSave: (row: EntryRow) => Promise<void>;
  onClose: () => void;
}) {
  const [row, setRow] = useState<EntryRow>(() => ({ ...blankEntry("settings"), ...initial }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [locating, setLocating] = useState(false);
  const [locationNote, setLocationNote] = useState("");
  const set = (key: string, value: string) => setRow((r) => ({ ...r, [key]: value }));
  const locate = () => {
    if (!navigator.geolocation) {
      setLocationNote("Location is unavailable on this device. Enter shop coordinates manually.");
      return;
    }
    setLocating(true);
    setLocationNote("");
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setRow((r) => ({
          ...r,
          latitude: position.coords.latitude.toFixed(6),
          longitude: position.coords.longitude.toFixed(6),
        }));
        setLocationNote(
          `Location captured. Approximate accuracy: ${Math.round(position.coords.accuracy)} metres. Review before saving.`,
        );
        setLocating(false);
      },
      () => {
        setLocationNote(
          "Could not access your location. Allow location access or enter the coordinates manually.",
        );
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
    );
  };
  return (
    <Modal title="Edit Business Profile" onClose={onClose} contained>
      <form
        className="flex flex-col min-h-0 overflow-hidden"
        onSubmit={async (e) => {
          e.preventDefault();
          const errors = validateEntries("settings", [row]);
          if (errors.length) {
            setError(errors.map((x) => `${x.column}: ${x.reason}`).join("; "));
            return;
          }
          setBusy(true);
          setError("");
          try {
            await onSave(row);
            onClose();
          } catch (err) {
            setError(errorText(err));
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="min-h-0 overflow-y-auto p-4 sm:p-5 space-y-6">
          {PROFILE_GROUPS.map((group) => (
            <section key={group.title} className="space-y-3">
              <h3 className="font-bold border-b pb-2">{group.title}</h3>
              {group.title === "Location & Delivery Details" && (
                <>
                  <p className="text-xs text-slate-500">
                    Use your current location while at the shop, then review the coordinates.
                    Nothing is saved until you select Save Profile.
                  </p>
                  <button
                    type="button"
                    className={ghostBtn}
                    disabled={locating || busy}
                    onClick={locate}
                  >
                    <MapPin className="w-4 h-4" />
                    {locating ? "Getting location…" : "Use my current location"}
                  </button>
                  {locationNote && (
                    <p role="status" className="text-xs text-slate-600">
                      {locationNote}
                    </p>
                  )}
                </>
              )}
              <div className="grid sm:grid-cols-2 gap-3">
                {group.keys.map((key) => {
                  const field = ENTRY_MODELS.settings.fields.find((f) => f.key === key)!;
                  return (
                    <Field
                      key={key}
                      label={field.label}
                      hint={
                        key === "whatsapp"
                          ? "Include country code, for example +255712345678"
                          : undefined
                      }
                    >
                      {key === "landmarks" ? (
                        <textarea
                          className={inputCls}
                          maxLength={1000}
                          value={row[key] ?? ""}
                          onChange={(e) => set(key, e.target.value)}
                        />
                      ) : (
                        <input
                          className={inputCls}
                          required={field.required}
                          type={
                            key === "email"
                              ? "email"
                              : ["website", "instagram", "facebook"].includes(key)
                                ? "url"
                                : ["latitude", "longitude"].includes(key)
                                  ? "number"
                                  : ["phone", "whatsapp"].includes(key)
                                    ? "tel"
                                    : "text"
                          }
                          step={["latitude", "longitude"].includes(key) ? "any" : undefined}
                          min={key === "latitude" ? -90 : key === "longitude" ? -180 : undefined}
                          max={key === "latitude" ? 90 : key === "longitude" ? 180 : undefined}
                          value={row[key] ?? ""}
                          onChange={(e) => set(key, e.target.value)}
                        />
                      )}
                    </Field>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
        <div className="shrink-0 border-t bg-white p-4 space-y-3">
          {error && (
            <p role="alert" className="text-sm text-rose-700 max-h-20 overflow-y-auto">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" className={ghostBtn} disabled={busy} onClick={onClose}>
              Cancel
            </button>
            <button className={primaryBtn} disabled={busy || locating} type="submit">
              {busy ? "Saving…" : "Save Profile"}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
