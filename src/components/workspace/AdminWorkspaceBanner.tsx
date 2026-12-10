import { Link } from "@tanstack/react-router";
import { useAuth } from "@/hooks/useAuth";

export function AdminWorkspaceBanner({
  businessName,
  viewingAsAdmin,
}: {
  businessName: string;
  viewingAsAdmin: boolean;
}) {
  const { isSuperAdmin, isLoading } = useAuth();
  if (isLoading || !isSuperAdmin || !viewingAsAdmin) return null;
  return (
    <aside
      aria-label="Platform administrator view"
      className="bg-[#0F172A] text-white px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-3 text-xs font-bold"
    >
      <span className="min-w-0 flex-1 break-words">
        Viewing {businessName} as platform administrator
      </span>
      <Link
        to="/admin"
        className="shrink-0 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 whitespace-nowrap"
      >
        Return to admin dashboard
      </Link>
    </aside>
  );
}
