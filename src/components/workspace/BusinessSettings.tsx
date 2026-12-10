import { ShelvesTab } from "./ShelvesTab";
import { StaffTab } from "./StaffTab";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Building2,
  Clock,
  Users,
  GitBranch,
  Timer,
  ArrowLeft,
  ArrowRight,
  Bike,
  Library,
  Store,
  Tags,
  Shapes,
  Upload,
  Download,
  CalendarClock,
} from "lucide-react";
import { toast } from "sonner";
import { EntryService } from "@/lib/pharmacy-service";
import type { Workspace } from "@/lib/pharmacy-types";
import { can } from "@/lib/workspace";
import { BusinessProfileEditor, BusinessProfileDetails } from "./BusinessProfileEditor";
import { ShiftSettings } from "./ShiftSettings";
import { BusinessHoursDashboard } from "./BusinessHoursDashboard";
import { cardCls, errorText, ghostBtn, inputCls, primaryBtn } from "./ws-ui";

type Page = "home" | "profile" | "businesses" | "hours" | "shifts" | "shelves" | "riders";
export function BusinessSettings({
  ws,
  all,
  onSwitch,
  onNavigate,
  allowedTabs,
}: {
  ws: Workspace;
  all: Workspace[];
  onSwitch: (id: string) => void;
  onNavigate: (tab: string) => void;
  allowedTabs: string[];
}) {
  const [page, setPage] = useState<Page>(() =>
    typeof window !== "undefined" && window.location.hash === "#settings/business-hours"
      ? "hours"
      : "home",
  );
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    const openHours = () => {
      if (window.location.hash === "#settings/business-hours") setPage("hours");
    };
    window.addEventListener("hashchange", openHours);
    return () => window.removeEventListener("hashchange", openHours);
  }, []);
  const goHome = () => {
    setPage("home");
    if (window.location.hash === "#settings/business-hours")
      window.history.replaceState(
        window.history.state,
        "",
        window.location.pathname + window.location.search,
      );
  };
  const [search, setSearch] = useState("");
  const qc = useQueryClient();
  const authorized = ws.role === "owner" || ws.role === "admin";
  const owner = ws.role === "owner";
  const profile = useQuery({
    queryKey: ["entry", ws.id, "settings"],
    queryFn: () => EntryService.list(ws.id, "settings"),
    enabled: authorized && page === "profile",
  });

  if (!authorized)
    return <p role="alert">Business settings are available to the business owner.</p>;
  const record = profile.data?.[0];
  const businesses = all.filter(
    (b) =>
      b.role === "owner" &&
      `${b.name} ${b.city ?? ""}`.toLowerCase().includes(search.toLowerCase()),
  );
  const cards = [
    {
      title: "Device transactions",
      description: "Review transactions that need attention. Synchronization runs automatically.",
      Icon: Timer,
      open: () => window.dispatchEvent(new Event("afyadawa:app-update")),
      show: true,
    },
    {
      title: "Business Profile",
      description: "Business details, registration, contact information and address.",
      Icon: Building2,
      open: () => setPage("profile"),
      show: true,
    },
    {
      title: "My Businesses",
      description: "Find and open businesses under your ownership.",
      Icon: Store,
      open: () => setPage("businesses"),
      show: owner,
    },
    {
      title: "Business Hours",
      description: "Weekly hours, breaks and daily reporting periods for all branches.",
      Icon: Clock,
      open: () => {
        setPage("hours");
        window.history.replaceState(window.history.state, "", "#settings/business-hours");
      },
      show: true,
    },
    {
      title: "Branches & Locations",
      description: "Manage your shops, warehouses and branch activity.",
      Icon: GitBranch,
      open: () => onNavigate("branches"),
      show: allowedTabs.includes("branches"),
    },
    {
      title: "Staff & Roles",
      description: "Manage employees, access roles and delivery riders.",
      Icon: Users,
      open: () => onNavigate("staff"),
      show: allowedTabs.includes("staff"),
    },
    {
      title: "Working Hours & Shifts",
      description: "Set employee working durations, reminders and report delivery controls.",
      Icon: CalendarClock,
      open: () => setPage("shifts"),
      show: owner,
    },

    {
      title: "Shelves",
      description: "Add and manage branch shelf and storage locations.",
      Icon: Library,
      open: () => setPage("shelves"),
      show: true,
    },
    {
      title: "Delivery Riders",
      description: "Manage rider accounts, invitations and access.",
      Icon: Bike,
      open: () => setPage("riders"),
      show: allowedTabs.includes("staff"),
    },
    {
      title: "Product categories",
      description: "Organize the existing product catalogue into categories.",
      Icon: Shapes,
      open: () => onNavigate("categories"),
      show: allowedTabs.includes("categories"),
    },
    {
      title: "Prices",
      description: "Review recorded buying and selling prices and edit product prices.",
      Icon: Tags,
      open: () => onNavigate("price-list"),
      show: allowedTabs.includes("price-list"),
    },
    {
      title: "Import stock",
      description: "Validate product and batch files before saving them to your business.",
      Icon: Upload,
      open: () => onNavigate("imports"),
      show: allowedTabs.includes("imports"),
    },
    {
      title: "Export stock",
      description: "Open current stock and export the products in your permitted branch scope.",
      Icon: Download,
      open: () => onNavigate("current-stock"),
      show: allowedTabs.includes("current-stock"),
    },
  ].filter((c) => c.show);
  const titles: Record<Page, string> = {
    home: "Settings",
    profile: "Business Profile",
    businesses: "My Businesses",
    hours: "Business Hours",
    shifts: "Working Hours & Shifts",
    shelves: "Shelves",
    riders: "Delivery Riders",
  };
  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2 text-xs text-slate-500">
        <span>{ws.name}</span>
        <span>/</span>
        <button onClick={goHome}>Settings</button>
        {page !== "home" && (
          <>
            <span>/</span>
            <span>{titles[page]}</span>
          </>
        )}
      </div>
      <div className="flex flex-wrap justify-between items-start gap-3">
        {page !== "hours" && (
          <div>
            <h1 className="text-2xl font-black text-slate-900">{titles[page]}</h1>
            <p className="text-sm text-slate-500">
              {page === "home" ? "Manage your business profile, opening hours and team." : ws.name}
            </p>
          </div>
        )}
        {page !== "home" && (
          <button className={ghostBtn} onClick={goHome}>
            <ArrowLeft className="w-4 h-4" />
            Back to Settings
          </button>
        )}
      </div>
      {page === "home" && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {cards.map(({ title, description, Icon, open }) => (
            <section key={title} className={`${cardCls} p-5 flex flex-col items-start gap-3`}>
              <span className="rounded-xl bg-blue-50 p-3 text-blue-600">
                <Icon className="w-5 h-5" />
              </span>
              <h2 className="font-black">{title}</h2>
              <p className="text-sm text-slate-500 flex-1">{description}</p>
              <button className={primaryBtn} onClick={open} aria-label={`Manage ${title}`}>
                Manage
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </section>
          ))}
        </div>
      )}
      {page === "profile" && (
        <section className={`${cardCls} p-5 space-y-4`}>
          <div className="flex justify-between items-center gap-3">
            <h2 className="font-bold">Business & Contact Details</h2>
            {can(ws, "manageStaff", ws.status) && (
              <button
                className={primaryBtn}
                disabled={profile.isLoading || profile.isError}
                onClick={() => setEditing(true)}
              >
                Edit Profile
              </button>
            )}
          </div>
          {profile.isLoading ? (
            <p>Loading profile…</p>
          ) : profile.error ? (
            <p role="alert">{errorText(profile.error)}</p>
          ) : (
            <BusinessProfileDetails record={record ?? {}} />
          )}
        </section>
      )}
      {page === "businesses" && (
        <section className={`${cardCls} p-5 space-y-4`}>
          <label className="block text-sm font-bold">
            Search businesses
            <input
              className={`${inputCls} mt-2`}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Name or city"
            />
          </label>
          {!businesses.length && (
            <p className="text-sm text-slate-500">No owned businesses match this search.</p>
          )}
          {businesses.map((b) => (
            <div
              key={b.id}
              className="flex flex-wrap items-center justify-between gap-3 border-t pt-4"
            >
              <div className="font-bold">
                {b.name}
                <p className="text-xs font-normal text-slate-500">
                  {b.city || "Location not provided"} ·{" "}
                  {b.business_type === "supplier" ? "Supplier" : "Pharmacy"}
                </p>
              </div>
              <button className={ghostBtn} onClick={() => onSwitch(b.id)}>
                Open business
              </button>
            </div>
          ))}
        </section>
      )}
      {page === "hours" && <BusinessHoursDashboard key={ws.id} ws={ws} />}
      {page === "shifts" && owner && <ShiftSettings ws={ws} section="shifts" />}
      {page === "shelves" && <ShelvesTab ws={ws} />}
      {page === "riders" && <StaffTab ws={ws} roleFilter="delivery_rider" />}
      {editing && (
        <BusinessProfileEditor
          initial={record}
          onClose={() => setEditing(false)}
          onSave={async (row) => {
            await EntryService.save(ws.id, "settings", row, record?.["id"]);
            await qc.invalidateQueries({ queryKey: ["entry", ws.id] });
            await qc.invalidateQueries({ queryKey: ["ws", ws.id] });
            await qc.invalidateQueries({ queryKey: ["workspaces"] });
            toast.success("Business profile saved");
          }}
        />
      )}
    </div>
  );
}
