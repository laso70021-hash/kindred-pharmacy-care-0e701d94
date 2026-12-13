import "./delivery-list.css";
import { useEffect, useState } from "react";
import { DeliveryTrackingSettings } from "./DeliveryTrackingSettings";
import { useAuth } from "@/hooks/useAuth";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Copy, ExternalLink, MessageCircle } from "lucide-react";
import { cloudhike } from "@/lib/cloudhike-browser-client";
import type { Workspace } from "@/lib/pharmacy-types";
import { formatDateDeterministic } from "@/lib/utils";
import { trackingUrl, whatsappTrackingUrl } from "@/lib/delivery-links";
import { SupplierOperationsService } from "@/lib/supplier-operations-service";
import { hasPermission } from "@/lib/access";
import { DELIVERY_LABELS, externalShipmentOptions } from "@/lib/delivery-status";
import {
  cardCls,
  Empty,
  Field,
  Modal,
  SectionHeader,
  errorText,
  ghostBtn,
  inputCls,
  primaryBtn,
} from "./ws-ui";

const LABEL = DELIVERY_LABELS;

type Job = {
  id: string;
  tracking_number: string;
  status: string;
  carrier_status?: string | null;
  dropoff_address: string;
  recipient_name: string | null;
  recipient_phone: string | null;
  created_at: string;
  carrier_type?: string;
  carrier_name?: string | null;
  carrier_phone?: string | null;
  pickup_branch_id?: string | null;
  rider_id?: string | null;
  estimated_arrival_at?: string | null;
  vehicle_kind?: string | null;
  vehicle_registration?: string | null;
  pickup_lat?: number | null;
  pickup_lng?: number | null;
  dropoff_lat?: number | null;
  dropoff_lng?: number | null;
};

export function DeliveriesTab({ ws, orderId }: { ws: Workspace; orderId?: string }) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const {
    data: jobs = [],
    isLoading,
    error: jobsError,
    refetch: refetchJobs,
  } = useQuery({
    queryKey: ["deliveries", ws.id, ws.access?.revision, ws.active_branch_id, orderId],
    queryFn: async () => {
      let query = cloudhike
        .from("delivery_jobs")
        .select(
          "id,tracking_number,status,carrier_status,dropoff_address,recipient_name,recipient_phone,created_at,carrier_type,carrier_name,carrier_phone,pickup_branch_id,rider_id,estimated_arrival_at,vehicle_kind,vehicle_registration,pickup_lat,pickup_lng,dropoff_lat,dropoff_lng",
        )
        .eq("pharmacy_id", ws.id);
      if (orderId) query = query.eq("wholesale_order_id", orderId);
      const { data, error } = await query.order("created_at", { ascending: false }).limit(200);
      if (error) throw error;
      return (data ?? []) as Job[];
    },
    refetchInterval: 15000,
  });
  const [share, setShare] = useState<Job | null>(null);
  const [configuration, setConfiguration] = useState<Job | null>(null);
  const [phone, setPhone] = useState("");
  const [tracking, setTracking] = useState<{ job: Job; number: string } | null>(null);
  const [trackingBusy, setTrackingBusy] = useState(false),
    [trackingError, setTrackingError] = useState("");
  const [note, setNote] = useState<{ job: Job; text: string } | null>(null);
  const [external, setExternal] = useState<{
    job: Job;
    status: string;
    note: string;
    recipient: string;
    proof: string;
  } | null>(null);
  const [externalBusy, setExternalBusy] = useState(false),
    [externalError, setExternalError] = useState("");
  const externalOptions = external
    ? externalShipmentOptions(external.job.status, external.job.carrier_status)
    : [];
  const [correction, setCorrection] = useState<{ job: Job; status: string; reason: string } | null>(
    null,
  );
  const [correctionBusy, setCorrectionBusy] = useState(false),
    [correctionError, setCorrectionError] = useState("");
  const refresh = () => void qc.invalidateQueries({ queryKey: ["deliveries", ws.id] });

  useEffect(() => {
    if (!external) return;
    const latest = jobs.find((job) => job.id === external.job.id);
    if (
      !latest ||
      (latest.status === external.job.status &&
        latest.carrier_status === external.job.carrier_status)
    ) return;

    const next = externalShipmentOptions(latest.status, latest.carrier_status);
    setExternal((current) => current?.job.id === latest.id
      ? { ...current, job: latest, status: next.includes(current.status) ? current.status : next[0] ?? "" }
      : current);
    setExternalError("This shipment changed in another session. The latest stage is loaded; review it before saving.");
  }, [external, jobs]);

  const saveNote = async () => {
    if (!note?.text.trim()) return;
    const { error } = await cloudhike.rpc("add_delivery_note", {
      _job: note.job.id,
      _note: note.text.trim(),
      _lat: null as unknown as number,
      _lng: null as unknown as number,
    });
    if (error) toast.error(errorText(error));
    else {
      toast.success("Update added");
      setNote(null);
    }
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Deliveries & Tracking"
        subtitle="Share each tracking link with the customer on WhatsApp so they can follow their order."
      />
      <div className={`${cardCls} p-5 overflow-x-auto delivery-list`}>
        {jobsError ? (
          <p role="alert">
            {errorText(jobsError)}{" "}
            <button className={ghostBtn} onClick={refresh}>
              Reload shipments
            </button>
          </p>
        ) : isLoading ? (
          <Empty>Loading deliveries…</Empty>
        ) : jobs.length === 0 ? (
          <Empty>
            {orderId
              ? "No shipments found for this order. Open fulfillment, quality & dispatch to assign transport for each warehouse."
              : "No deliveries yet. Send a sale to a rider from the Cashier screen."}
          </Empty>
        ) : (
          <table role="table" className="w-full text-left text-xs min-w-[760px] delivery-records-table">
            <thead role="rowgroup">
              <tr role="row" className="border-b border-slate-200 text-slate-400 uppercase text-[10px] font-bold">
                <th className="py-2">Tracking</th>
                <th className="py-2">Customer</th>
                <th className="py-2">Address</th>
                <th className="py-2">Assigned driver / transport</th>
                <th className="py-2">Status</th>
                <th className="py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody role="rowgroup" className="divide-y divide-slate-100">
              {jobs.map((j) => {
                const url = trackingUrl(j.id);
                return (
                  <tr role="row" key={j.id}>
                    <td className="py-2.5" data-label="Tracking">
                      <div className="font-black text-slate-900">{j.tracking_number}</div>
                      <div className="text-slate-400">{formatDateDeterministic(j.created_at)}</div>
                    </td>
                    <td className="py-2.5" data-label="Customer">
                      <div className="font-semibold">{j.recipient_name || "—"}</div>
                      <div className="text-slate-400">{j.recipient_phone}</div>
                    </td>
                    <td className="py-2.5 max-w-[200px]" data-label="Address">{j.dropoff_address}</td>
                    <td className="py-2.5" data-label="Driver / transport">
                      <b>{j.carrier_name || "Staff driver"}</b>
                      {j.carrier_phone && <div>{j.carrier_phone}</div>}
                    </td>
                    <td className="py-2.5" data-label="Status">
                      <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 font-bold">
                        {LABEL[j.carrier_status || j.status] ?? j.status}
                      </span>
                    </td>
                    <td className="py-2.5" data-label="Actions">
                      <div className="flex flex-wrap justify-end gap-1.5">
                        <a className={ghostBtn} href={url} target="_blank" rel="noreferrer">
                          <ExternalLink className="w-3.5 h-3.5" /> Tracking link
                        </a>
                        {hasPermission(ws, "deliveries.manage", j.pickup_branch_id ?? null, true) &&
                          !["delivered", "failed", "returned", "cancelled"].includes(j.status) && (
                            <button className={ghostBtn} onClick={() => setConfiguration(j)}>
                              Tracking details
                            </button>
                          )}
                        {hasPermission(
                          ws,
                          "deliveries.manage",
                          j.pickup_branch_id ?? null,
                          true,
                        ) && (
                          <button
                            className={ghostBtn}
                            onClick={() => {
                              setTracking({ job: j, number: j.tracking_number });
                              setTrackingError("");
                            }}
                          >
                            Add / edit tracking number
                          </button>
                        )}
                        <button
                          className={ghostBtn}
                          aria-label="Copy tracking link"
                          onClick={() =>
                            void navigator.clipboard
                              .writeText(url)
                              .then(() => toast.success("Link copied"))
                          }
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          className={primaryBtn}
                          onClick={() => {
                            setShare(j);
                            setPhone(j.recipient_phone ?? "");
                          }}
                        >
                          <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
                        </button>
                        {j.carrier_type &&
                          j.carrier_type !== "staff" &&
                          j.status === "delivered" &&
                          hasPermission(ws, "dispatch.manage", j.pickup_branch_id ?? null, true) &&
                          hasPermission(
                            ws,
                            "deliveries.manage",
                            j.pickup_branch_id ?? null,
                            true,
                          ) && (
                            <button
                              className={ghostBtn}
                              onClick={() => {
                                setCorrection({ job: j, status: "in_transit", reason: "" });
                                setCorrectionError("");
                              }}
                            >
                              Update status
                            </button>
                          )}
                        {(!j.carrier_type || j.carrier_type === "staff") &&
                          !["delivered", "cancelled", "failed", "returned"].includes(j.status) &&
                          j.rider_id === user?.id && (
                            <a className={ghostBtn} href={url}>
                              Open rider controls
                            </a>
                          )}
                        {j.carrier_type &&
                          j.carrier_type !== "staff" &&
                          externalShipmentOptions(j.status, j.carrier_status).length > 0 &&
                          hasPermission(ws, "dispatch.manage", j.pickup_branch_id ?? null, true) &&
                          hasPermission(
                            ws,
                            "deliveries.manage",
                            j.pickup_branch_id ?? null,
                            true,
                          ) && (
                            <button
                              className={ghostBtn}
                              onClick={() => {
                                setExternal({
                                  job: j,
                                  status: externalShipmentOptions(j.status, j.carrier_status)[0] ?? "",
                                  note: "",
                                  recipient: "",
                                  proof: "",
                                });
                                setExternalError("");
                              }}
                            >
                              Update status
                            </button>
                          )}
                        {!["delivered", "cancelled"].includes(j.status) && (
                          <button
                            className={ghostBtn}
                            onClick={() => setNote({ job: j, text: "" })}
                          >
                            Add update
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {tracking && (
        <Modal
          title="Add / edit tracking number"
          contained
          onClose={() => {
            if (!trackingBusy) setTracking(null);
          }}
        >
          <div className="p-4 min-h-0 overflow-auto space-y-3">
            <Field
              label="Tracking number"
              hint="Enter the unique shipment or transport company tracking number."
            >
              <input
                className={inputCls}
                maxLength={100}
                aria-label="Tracking number"
                value={tracking.number}
                onChange={(e) => setTracking({ ...tracking, number: e.target.value })}
              />
            </Field>
            <p className="text-xs text-slate-500">
              The existing customer tracking link will keep working. The new number appears on
              tracking and WhatsApp messages. Previously issued documents keep their original
              reference.
            </p>
            {trackingError && (
              <p role="alert" className="text-red-700">
                {trackingError}
              </p>
            )}
          </div>
          <footer className="p-4 border-t shrink-0 flex justify-end gap-2">
            <button className={ghostBtn} disabled={trackingBusy} onClick={() => setTracking(null)}>
              Cancel
            </button>
            <button
              className={primaryBtn}
              disabled={
                trackingBusy ||
                !tracking.number.trim() ||
                tracking.number.trim() === tracking.job.tracking_number
              }
              onClick={async () => {
                setTrackingBusy(true);
                setTrackingError("");
                try {
                  await SupplierOperationsService.setTrackingNumber(
                    tracking.job.id,
                    tracking.job.tracking_number,
                    tracking.number.trim(),
                  );
                  setTracking(null);
                  toast.success("Tracking number saved");
                  refresh();
                  void qc.invalidateQueries({ queryKey: ["wholesale"] });
                } catch (e) {
                  setTrackingError(errorText(e));
                } finally {
                  setTrackingBusy(false);
                }
              }}
            >
              {trackingBusy ? "Saving…" : "Save tracking number"}
            </button>
          </footer>
        </Modal>
      )}
      {correction && (
        <Modal
          title={`Update status · ${correction.job.tracking_number}`}
          contained
          onClose={() => {
            if (!correctionBusy) setCorrection(null);
          }}
        >
          <div className="p-4 min-h-0 overflow-auto space-y-3">
            <p className="text-sm">
              Current status: Delivered. Correct a delivery marked by mistake. Received or completed
              orders cannot be reopened; use Sales Return for returned goods.
            </p>
            <Field label="New delivery status">
              <select
                className={inputCls}
                value={correction.status}
                onChange={(e) => setCorrection({ ...correction, status: e.target.value })}
              >
                <option value="in_transit">In transit</option>
                <option value="local_facility">Arrived at local facility</option>
                <option value="arrived">Out for delivery</option>
              </select>
            </Field>
            <Field label="Reason for correction">
              <textarea
                className={inputCls}
                maxLength={2000}
                value={correction.reason}
                onChange={(e) => setCorrection({ ...correction, reason: e.target.value })}
              />
            </Field>
            <p className="text-xs text-slate-500">
              This correction is recorded in delivery history and updates the linked order. It does
              not change stock or payments.
            </p>
            {correctionError && (
              <p role="alert" className="text-red-700">
                {correctionError}
              </p>
            )}
          </div>
          <footer className="p-4 border-t shrink-0 flex justify-end gap-2">
            <button
              className={ghostBtn}
              disabled={correctionBusy}
              onClick={() => setCorrection(null)}
            >
              Cancel
            </button>
            <button
              className={primaryBtn}
              disabled={correctionBusy || !correction.reason.trim()}
              onClick={async () => {
                setCorrectionBusy(true);
                setCorrectionError("");
                try {
                  await SupplierOperationsService.correctDeliveryStatus(
                    correction.job.id,
                    correction.job.status,
                    correction.status,
                    correction.reason.trim(),
                  );
                  setCorrection(null);
                  toast.success("Delivery status updated");
                  refresh();
                  void qc.invalidateQueries({ queryKey: ["wholesale"] });
                } catch (e) {
                  setCorrectionError(errorText(e));
                } finally {
                  setCorrectionBusy(false);
                }
              }}
            >
              {correctionBusy ? "Saving…" : "Save status"}
            </button>
          </footer>
        </Modal>
      )}

      {external && (
        <Modal
          title={`Transport update · ${external.job.tracking_number}`}
          contained
          onClose={() => {
            if (!externalBusy) setExternal(null);
          }}
        >
          <div className="p-4 min-h-0 overflow-auto space-y-3">
            <p>
              {external.job.carrier_name} · Record the status reported by the driver or company.
            </p>
            <p className="text-xs text-slate-500">
              Current status:{" "}
              {LABEL[external.job.carrier_status || external.job.status] ?? external.job.status}.
              Choose the next reported stage. Payment confirmation is managed on the sales order.
            </p>
            <Field label="Transport status">
              <select
                className={inputCls}
                value={external.status}
                onChange={(e) => setExternal({ ...external, status: e.target.value })}
              >
                {externalOptions.map((status) => (
                    <option key={status} value={status}>
                      {LABEL[status] ?? status}
                    </option>
                  ))}
              </select>
            </Field>
            {!externalOptions.length && <p className="text-xs text-slate-500">There are no further transport stages to record for this shipment.</p>}
            {["returning", "returned"].includes(external.status) && (
              <p className="text-sm text-amber-800">
                This records the parcel returning to its sender. Use the linked Sales Return
                workflow to inspect returned goods, update stock and issue any refund.
              </p>
            )}
            <Field label="Update details">
              <textarea
                className={inputCls}
                maxLength={2000}
                value={external.note}
                onChange={(e) => setExternal({ ...external, note: e.target.value })}
              />
            </Field>
            {external.status === "delivered" && (
              <>
                <Field label="Received by">
                  <input
                    className={inputCls}
                    maxLength={200}
                    value={external.recipient}
                    onChange={(e) => setExternal({ ...external, recipient: e.target.value })}
                  />
                </Field>
                <Field label="Delivery proof / consignment reference">
                  <input
                    className={inputCls}
                    maxLength={1000}
                    value={external.proof}
                    onChange={(e) => setExternal({ ...external, proof: e.target.value })}
                  />
                </Field>
              </>
            )}
            {externalError && (
              <p role="alert" className="text-red-700">
                {externalError}
              </p>
            )}
          </div>
          <footer className="p-4 border-t shrink-0">
            <button
              className={primaryBtn}
              disabled={
                externalBusy ||
                !externalOptions.includes(external.status) ||
                !external.note.trim() ||
                (external.status === "delivered" &&
                  (!external.recipient.trim() || !external.proof.trim()))
              }
              onClick={async () => {
                setExternalBusy(true);
                setExternalError("");
                try {
                  await SupplierOperationsService.updateExternal(
                    external.job.id,
                    external.status,
                    external.note,
                    external.recipient,
                    external.proof,
                  );
                  setExternal(null);
                  refresh();
                  void qc.invalidateQueries({ queryKey: ["wholesale"] });
                } catch (e) {
                  const message = errorText(e);
                  if (/not available from the current delivery stage|reload shipments/i.test(message)) {
                    const latest = await refetchJobs();
                    const currentJob = latest.data?.find((job) => job.id === external.job.id);
                    if (currentJob) {
                      const next = externalShipmentOptions(currentJob.status, currentJob.carrier_status);
                      setExternal((current) => current?.job.id === currentJob.id
                        ? { ...current, job: currentJob, status: next.includes(current.status) ? current.status : next[0] ?? "" }
                        : current);
                      setExternalError(next.length
                        ? "Shipment status changed after this form opened. The latest stage is loaded; review the next valid stage and save again."
                        : "Shipment status changed and has no further transport stages.");
                    } else {
                      setExternalError("Shipment status changed elsewhere. Reload the delivery list and reopen this update.");
                    }
                  } else {
                    setExternalError(message);
                  }
                } finally {
                  setExternalBusy(false);
                }
              }}
            >
              {externalBusy ? "Saving…" : "Save transport update"}
            </button>
          </footer>
        </Modal>
      )}

      {configuration && (
        <DeliveryTrackingSettings
          job={configuration}
          onClose={() => setConfiguration(null)}
          onSaved={refresh}
          isOwner={ws.role === "owner"}
        />
      )}
      {share && (
        <Modal title={`Share ${share.tracking_number} on WhatsApp`} onClose={() => setShare(null)}>
          <div className="space-y-3">
            <Field label="Customer WhatsApp number" hint="e.g. 0712 345 678 or +255712345678">
              <input
                className={inputCls}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0712 345 678"
                inputMode="tel"
              />
            </Field>
            <button
              className={primaryBtn}
              disabled={phone.replace(/\D/g, "").length < 9}
              onClick={() => {
                window.open(
                  whatsappTrackingUrl(ws.name, share.tracking_number, trackingUrl(share.id), phone),
                  "_blank",
                );
                setShare(null);
              }}
            >
              <MessageCircle className="w-3.5 h-3.5" /> Open customer chat
            </button>
          </div>
        </Modal>
      )}
      {note && (
        <Modal title={`Update for ${note.job.tracking_number}`} onClose={() => setNote(null)}>
          <div className="space-y-3">
            <Field label="Update">
              <input
                className={inputCls}
                value={note.text}
                onChange={(e) => setNote({ ...note, text: e.target.value })}
                placeholder="e.g. Traffic jam, arriving in 20 minutes"
              />
            </Field>
            <button className={primaryBtn} onClick={() => void saveNote()}>
              Save update
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
