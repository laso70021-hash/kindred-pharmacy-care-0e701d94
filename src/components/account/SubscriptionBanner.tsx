import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { daysLeft, effectiveStatus } from "@/lib/billing";
import { canManageSubscription } from '@/lib/dashboard-roles';

export function SubscriptionBanner({
  business,
  role,
  permissions,
}: {
  business: { id?: string; status: string; trial_ends_at?: string | null; subscription_ends_at?: string | null };
  role?: string;
  permissions?: string[] | undefined;
}) {
  const [now, setNow] = useState<Date | undefined>();
  useEffect(() => {
    setNow(new Date());
    const timer = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);
  if (!now) return null;
  const status = effectiveStatus(business, now);
  if (status !== "trial" && status !== "expired") return null;
  const remaining = daysLeft(business.trial_ends_at, now);
  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-3 border-b px-4 sm:px-6 py-3 text-sm ${status === "expired" ? "border-rose-200 bg-rose-50 text-rose-900" : "border-blue-200 bg-blue-50 text-blue-900"}`}
    >
      <span>
        {status === "trial"
          ? `Free trial · ${remaining} day${remaining === 1 ? "" : "s"} remaining`
          : "Subscription expired · your workspace is read-only"}
      </span>
      {canManageSubscription(role,permissions) ? <Link to="/account" hash={role==='manager'&&business.id?`subscription-${business.id}`:'subscription'} className="font-bold underline">
        {status === "trial" ? "Upgrade to a paid plan" : "Renew your subscription"}
      </Link> : status === 'expired' ? <span className="text-xs">Contact your business owner or manager.</span> : null}
    </div>
  );
}
