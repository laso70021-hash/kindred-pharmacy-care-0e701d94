import { useState } from "react";
import {
  ArrowLeft,
  Check,
  Copy,
  HelpCircle,
  MessageCircle,
  Phone,
  Truck,
  UserRound,
} from "lucide-react";
import { DeliveryMap } from "./DeliveryMap";
import { DELIVERY_LABELS, DELIVERY_EXCEPTIONS } from "@/lib/delivery-status";
import {
  trackingDate,
  trackingProgress,
  trackingStages,
  verifiedRiderPhone,
  type TrackingShipment,
  type TrackingDetails,
} from "@/lib/delivery-tracking";
import { BRAND } from "@/lib/brand";
import "./delivery-tracking.css";
import { RiderTrackingActions } from "./RiderTrackingActions";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";

type Props = {
  shipment: TrackingShipment;
  details?: TrackingDetails | undefined;
  isSignedIn: boolean;
  detailsError?: string | undefined;
  live: boolean;
  refreshing?: boolean;
  onRefresh: () => void;
  onSubmit: (
    kind: "message" | "help" | "rating",
    body: string,
    rating: number | null,
    request: string,
  ) => Promise<unknown>;
};
export function DeliveryTrackingView({
  shipment: s,
  details,
  isSignedIn,
  detailsError,
  live,
  onRefresh,
  onSubmit,
}: Props) {
  const [panel, setPanel] = useState<"message" | "help" | "rating" | null>(null),
    [body, setBody] = useState(""),
    [rating, setRating] = useState(5),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState("");
  const [request, setRequest] = useState("");
  const shown = s.carrier_status || s.status,
    delivered = shown === "delivered",
    stages = trackingStages(s),
    index = trackingProgress(s),
    exception = DELIVERY_EXCEPTIONS.includes(shown);
  const phone = verifiedRiderPhone(details),
    rider = details?.rider;
  const copy = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setNotice(label + " copied");
    } catch {
      setNotice("Could not copy. " + value);
    }
  };
  const open = (kind: "message" | "help" | "rating") => {
    setBody("");
    setRequest(crypto.randomUUID());
    setNotice("");
    setPanel(kind);
  };
  const signIn = (
    <a href={`/auth?redirect=${encodeURIComponent("/track/" + s.id)}`}>
      Sign in to your delivery account
    </a>
  );
  const heading = delivered
    ? "Delivered"
    : exception
      ? (DELIVERY_LABELS[shown] ?? shown)
      : s.estimated_arrival_at
        ? `Arriving ${trackingDate(s.estimated_arrival_at)}`
        : "Your delivery is on its way";
  const timeline = (
    <ol className="dt-timeline" aria-label="Delivery progress">
      {stages.map((stage, i) => (
        <li
          key={stage.key}
          className={stage.done ? "is-complete" : ""}
          aria-current={i === index ? "step" : undefined}
        >
          <span className="dt-dot">{stage.done ? <Check size={12} /> : null}</span>
          <span>{stage.label}</span>
          <time dateTime={stage.at ?? undefined}>
            {trackingDate(stage.at) ?? (stage.done ? "Time not recorded" : "Pending")}
          </time>
        </li>
      ))}
    </ol>
  );
  const contacts = (
    <section className={`dt-card dt-rider ${delivered ? "dt-completion" : ""}`}>
      <h2>{delivered ? "Delivery completed" : "Assigned rider"}</h2>
      {delivered ? (
        <>
          <p>Rate your delivery experience</p>
          <div className="dt-actions">
            <button className="dt-primary" onClick={() => open("rating")}>
              Rate delivery
            </button>
            <button onClick={() => open("help")}>Get help</button>
          </div>
        </>
      ) : (
        <>
          <div className="dt-rider-person">
            {rider?.avatar_url ? (
              <img
                src={rider.avatar_url}
                alt="Assigned rider"
                onError={(e) => {
                  e.currentTarget.style.display = "none";
                }}
              />
            ) : (
              <span className="dt-avatar">
                <UserRound size={24} />
              </span>
            )}
            <div>
              <strong>{rider?.name || "Your delivery rider"}</strong>
              {details?.vehicle_registration && (
                <small>Vehicle: {details.vehicle_registration}</small>
              )}
              <p>
                {s.vehicle_kind ? (
                  <>
                    <Truck size={14} /> {s.vehicle_kind}
                  </>
                ) : (
                  "Vehicle details not available"
                )}
              </p>
              {phone && (
                <small>
                  {rider?.verification} · {phone}
                </small>
              )}
            </div>
          </div>
          <div className="dt-actions">
            {phone ? (
              <a className="dt-primary" href={`tel:${phone}`}>
                <Phone size={17} /> Call rider
              </a>
            ) : (
              <button disabled>
                <Phone size={17} /> Call rider
              </button>
            )}
            <button disabled={!details?.can_message} onClick={() => open("message")}>
              <MessageCircle size={17} /> Message rider
            </button>
          </div>
          {phone && (
            <button className="dt-copy-phone" onClick={() => void copy(phone, "Rider number")}>
              <Copy size={14} /> No calling app? Copy number
            </button>
          )}
          {!phone && (
            <p className="dt-muted">
              {!isSignedIn
                ? signIn
                : detailsError
                  ? "You do not have access to this shipment’s rider contact."
                  : "A business-verified rider number is not available yet."}
            </p>
          )}
          {!details?.can_message && isSignedIn && !detailsError && (
            <p className="dt-muted">
              Messaging becomes available when an active rider is assigned.
            </p>
          )}
        </>
      )}
    </section>
  );
  return (
    <div
      className={`delivery-tracking ${delivered ? "dt-is-delivered" : ""} ${exception ? "dt-is-exception" : ""}`}
    >
      <header className="dt-header">
        <a href="/" className="dt-brand">
          <img src={BRAND.markUrl} alt="" /> afyadawa
        </a>
        <nav aria-label="Tracking navigation">
          <a href="/pharmacy">Overview</a>
          <a href="/pharmacy">My orders</a>
          <a href={"/track/" + s.id} aria-current="page">
            Track shipment
          </a>
        </nav>
        <button onClick={() => open("help")}>Help</button>
        <a href="/auth">Account</a>
      </header>
      <main className="dt-main">
        <div className="dt-page-heading">
          <p>My orders / Shipments / {s.tracking_number}</p>
          <h1>Shipment tracking</h1>
          <p>Track and manage your delivery in one place.</p>
        </div>
        <section className="dt-summary dt-card">
          <div className="dt-summary-fields">
            <div>
              <small>Tracking number</small>
              <strong>{s.tracking_number}</strong>
              <button
                aria-label="Copy tracking number"
                onClick={() => void copy(s.tracking_number, "Tracking number")}
              >
                <Copy size={15} />
              </button>
            </div>
            <div>
              <small>Shipping route</small>
              <strong>
                {s.pickup_address || "Origin not recorded"} → {s.dropoff_address}
              </strong>
            </div>
            <div>
              <small>{delivered ? "Delivered at" : "Estimated arrival"}</small>
              <strong>
                {trackingDate(delivered ? s.delivered_at : s.estimated_arrival_at) ??
                  "Not available yet"}
              </strong>
            </div>
            <span className="dt-status">{DELIVERY_LABELS[shown] ?? shown}</span>
          </div>
          <ol className="dt-stepper" aria-label="Shipment stages">
            {stages.map((stage, i) => (
              <li key={stage.key} className={stage.done ? "is-complete" : ""}>
                <span>{stage.done ? <Check size={14} /> : i + 1}</span>
                <small>{stage.label}</small>
              </li>
            ))}
          </ol>
        </section>
        <div className="dt-layout">
          <div className="dt-left">
            <section className="dt-map-card dt-card">
              <div className="dt-map-heading">
                <h2>Shipment location</h2>
                <p>
                  {live
                    ? "Live updates connected"
                    : "Reconnecting live updates · automatic refresh remains active"}
                </p>
              </div>
              <div className="dt-mobile-map-controls">
                <a href="/pharmacy" aria-label="Back to orders">
                  <ArrowLeft size={19} />
                </a>
                <button aria-label="Get delivery help" onClick={() => open("help")}>
                  <HelpCircle size={19} />
                </button>
              </div>
              <DeliveryMap location={s} vehicle={s.vehicle_kind} routePoints={s.route_points} />
              <button
                className="dt-map-tracking"
                onClick={() => void copy(s.tracking_number, "Tracking number")}
              >
                <Copy size={13} /> {s.tracking_number}
              </button>
            </section>
            <section className="dt-mobile-panel">
              <div className="dt-handle" />
              <h1>
                {heading}
                {delivered && (
                  <span className="dt-delivered-check">
                    <Check />
                  </span>
                )}
              </h1>
              <p>
                {delivered
                  ? `${trackingDate(s.delivered_at) ?? "Delivery time not recorded"} · Step 7 of 7`
                  : s.estimated_arrival_at
                    ? "Estimated arrival · East Africa Time"
                    : "ETA not available yet"}
              </p>
              <div className="dt-segments" aria-label={`Step ${Math.max(0, index + 1)} of 7`}>
                {stages.map((stage) => (
                  <span key={stage.key} className={stage.done ? "is-complete" : ""} />
                ))}
              </div>
              <div className="dt-mobile-stage">
                {DELIVERY_LABELS[shown] ?? shown}
                <span>Step {Math.max(0, index + 1)} of 7</span>
              </div>
              {!delivered && contacts}
              <section className="dt-mobile-info">
                <small>Tracking number</small>
                <strong>{s.tracking_number}</strong>
                <button onClick={() => void copy(s.tracking_number, "Tracking number")}>
                  <Copy size={14} /> Copy
                </button>
                <div>
                  <p>
                    From
                    <br />
                    <b>{s.pickup_address || "Origin not recorded"}</b>
                  </p>
                  <span>→</span>
                  <p>
                    To
                    <br />
                    <b>{s.dropoff_address}</b>
                  </p>
                </div>
              </section>
              <h2>Delivery progress</h2>
              {timeline}
              {delivered && contacts}
              {details?.is_assigned_rider && (
                <RiderTrackingActions shipment={s} details={details} onRefresh={onRefresh} />
              )}
            </section>
            <section className="dt-card dt-shipment-info">
              <h2>Shipment information</h2>
              <p>
                Origin: <b>{s.pickup_address || "Not recorded"}</b>
                <span>
                  Destination: <b>{s.dropoff_address}</b>
                </span>
                <span>
                  Reference: <b>{s.tracking_number}</b>
                </span>
              </p>
              {s.rider_seen_at && <p>Location updated {trackingDate(s.rider_seen_at)}</p>}
            </section>
          </div>
          <aside className="dt-right">
            {contacts}
            {details?.is_assigned_rider && (
              <RiderTrackingActions shipment={s} details={details} onRefresh={onRefresh} />
            )}
            <section className="dt-card">
              <h2>Delivery activity</h2>
              {timeline}
            </section>
          </aside>
        </div>
        <footer className="dt-footer">
          <span>
            {live ? "Live tracking" : "Checking for updates"} · Times shown in East Africa Time
          </span>
          <button onClick={onRefresh}>Refresh tracking</button>
        </footer>
        <p role="status" className="dt-notice">
          {notice}
        </p>
      </main>
      {panel && (
        <Dialog
          open
          onOpenChange={(value) => {
            if (!value && !busy) setPanel(null);
          }}
        >
          <DialogContent
            className="delivery-tracking dt-modal"
            aria-describedby={undefined}
            onEscapeKeyDown={(event) => {
              if (busy) event.preventDefault();
            }}
            onPointerDownOutside={(event) => {
              if (busy) event.preventDefault();
            }}
          >
            <DialogTitle id="dt-form-title">
              {panel === "rating"
                ? "Rate delivery"
                : panel === "message"
                  ? "Message rider"
                  : "Get delivery help"}
            </DialogTitle>
            {!isSignedIn || detailsError || (panel === "rating" && !details?.can_rate) ? (
              <p>
                {isSignedIn
                  ? panel === "rating"
                    ? "Only the receiving customer can rate this delivery."
                    : "Only authorized shipment participants can send delivery messages and feedback."
                  : signIn}
              </p>
            ) : (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setBusy(true);
                  setNotice("");
                  try {
                    await onSubmit(panel, body, panel === "rating" ? rating : null, request);
                    setPanel(null);
                    setNotice(
                      panel === "help"
                        ? "Your help request was saved and sent to the delivery team."
                        : panel === "rating"
                          ? "Your rating was saved."
                          : "Message sent.",
                    );
                  } catch (e) {
                    setNotice(e instanceof Error ? e.message : "Could not save. Try again.");
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <div className="dt-form-scroll">
                  {panel === "rating" && (
                    <label>
                      Rating
                      <select value={rating} onChange={(e) => setRating(Number(e.target.value))}>
                        {[5, 4, 3, 2, 1].map((n) => (
                          <option key={n} value={n}>
                            {n} stars
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  {panel === "message" && (
                    <div className="dt-messages" aria-label="Shipment messages">
                      {details?.interactions
                        .filter((i) => i.kind === "message")
                        .map((i) => (
                          <p key={i.id}>
                            <b>{i.mine ? "You" : "Delivery team"}:</b> {i.body}
                            <small>{trackingDate(i.created_at)}</small>
                          </p>
                        ))}
                    </div>
                  )}
                  <label>
                    {panel === "rating" ? "Feedback (optional)" : "Message"}
                    <textarea
                      maxLength={2000}
                      required={panel !== "rating"}
                      value={body}
                      onChange={(e) => setBody(e.target.value)}
                    />
                  </label>
                  <p role="alert">{notice}</p>
                </div>
                <footer>
                  <button type="button" disabled={busy} onClick={() => setPanel(null)}>
                    Cancel
                  </button>
                  <button
                    className="dt-primary"
                    disabled={busy || (panel !== "rating" && !body.trim())}
                  >
                    {busy ? "Saving…" : "Send"}
                  </button>
                </footer>
              </form>
            )}
            {(!isSignedIn || detailsError || (panel === "rating" && !details?.can_rate)) && (
              <button onClick={() => setPanel(null)}>Close</button>
            )}
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
