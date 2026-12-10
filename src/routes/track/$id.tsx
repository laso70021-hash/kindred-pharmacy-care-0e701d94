import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { DeliveryTrackingService } from "@/lib/pharmacy-service";
import { DeliveryTrackingView } from "@/components/common/DeliveryTrackingView";
export const Route = createFileRoute("/track/$id")({
  head: () => ({
    meta: [
      { title: "Track Your Delivery | Afyadawa" },
      {
        name: "description",
        content: "Follow your pharmacy delivery live, from pickup to your door.",
      },
      { property: "og:title", content: "Track Your Delivery | Afyadawa" },
      {
        property: "og:description",
        content: "Follow your pharmacy delivery live, from pickup to your door.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: TrackPage,
});

function TrackPage() {
  const { id } = Route.useParams();
  const { user } = useAuth();
  const qc = useQueryClient();
  const [live, setLive] = useState(false);
  const shipment = useQuery({
    queryKey: ["public-track", id],
    queryFn: () => DeliveryTrackingService.shipment(id),
    refetchInterval: live ? 60000 : 15000,
  });
  const details = useQuery({
    queryKey: ["tracking-details", id, user?.id],
    queryFn: () => DeliveryTrackingService.details(id),
    enabled: !!user && !!shipment.data,
    retry: false,
    refetchInterval: live ? 60000 : 15000,
  });
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["public-track", id] });
    void qc.invalidateQueries({ queryKey: ["tracking-details", id] });
  };
  useEffect(() => {
    let active = true;
    setLive(false);
    const events = new EventSource("/api/deliveries/events?job=" + encodeURIComponent(id));
    events.onopen = () => {
      if (active) setLive(true);
    };
    events.onmessage = () => {
      if (active) {
        void qc.invalidateQueries({ queryKey: ["public-track", id] });
        void qc.invalidateQueries({ queryKey: ["tracking-details", id] });
      }
    };
    events.onerror = () => {
      if (active) setLive(false);
    };
    return () => {
      active = false;
      events.close();
    };
  }, [id, qc]);
  if (shipment.isLoading)
    return (
      <main className="min-h-screen grid place-items-center bg-slate-50">
        <p role="status">Loading your delivery…</p>
      </main>
    );
  if (shipment.error)
    return (
      <main className="min-h-screen grid place-items-center bg-slate-50">
        <div role="alert">
          <h1>Tracking is temporarily unavailable</h1>
          <p>Check your connection and try again.</p>
          <button onClick={() => void shipment.refetch()}>Retry</button>
        </div>
      </main>
    );
  if (!shipment.data)
    return (
      <main className="min-h-screen grid place-items-center bg-slate-50">
        <div>
          <h1>Delivery not found</h1>
          <p>Check the tracking link you received.</p>
          <a href="/">Return to Afyadawa</a>
        </div>
      </main>
    );
  return (
    <DeliveryTrackingView
      key={`${id}:${user?.id ?? "public"}`}
      shipment={shipment.data}
      details={details.error ? undefined : details.data}
      isSignedIn={!!user}
      detailsError={details.error ? "Shipment access unavailable" : undefined}
      live={live}
      onRefresh={refresh}
      onSubmit={async (kind, body, rating, request) => {
        const result = await DeliveryTrackingService.interact(id, kind, body, rating, request);
        refresh();
        return result;
      }}
    />
  );
}
