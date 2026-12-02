import { useAuth } from "@/hooks/useAuth";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { WholesaleService, type WholesaleOrder } from "@/lib/pharmacy-service";
import { ghostBtn, errorText } from "./ws-ui";
export function OrderSharing({
  order,
  onRefresh,
}: {
  order: WholesaleOrder;
  onRefresh: () => void;
}) {
  const { user } = useAuth();
  const [opened, setOpened] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const readers = useQuery({
    queryKey: ["order-readers", user?.id, order.id, order.revision],
    queryFn: () => WholesaleService.readers(order.id),
    enabled: opened && !!user,
    refetchInterval: opened ? 30000 : false,
  });
  const open = async () => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await WholesaleService.readers(order.id, true);
      setOpened(true);
      await readers.refetch();
      onRefresh();
    } catch (error) {
      setError(errorText(error));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section aria-label={`Sharing ${order.order_number}`} className="text-xs">
      <button className={ghostBtn} disabled={busy} onClick={() => void open()}>
        {busy ? "Opening…" : "Open shared order · seen by"}
      </button>
      {opened && (
        <div className="rounded-lg bg-slate-50 p-3 mt-2">
          <p>
            Shared with authorized buyer and supplier team members. Seen status is recorded when
            they open this shared-order panel.
          </p>
          {readers.data?.length ? (
            readers.data.map((reader, index) => (
              <p key={index} className="mt-1">
                {reader.name} · {reader.current ? "Seen latest version" : "Seen an earlier version"}{" "}
                ·{" "}
                {new Date(reader.seenAt).toLocaleString("en-GB", {
                  timeZone: "Africa/Dar_es_Salaam",
                })}
              </p>
            ))
          ) : (
            <p>No recorded views yet.</p>
          )}
          {readers.error && <p role="alert">{errorText(readers.error)}</p>}
        </div>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
