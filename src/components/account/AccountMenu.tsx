import { Link } from "@tanstack/react-router";
import { LayoutDashboard, LogOut, Settings, UserRound, RefreshCw, CreditCard } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useQuery } from '@tanstack/react-query';
import { WorkspaceService } from '@/lib/pharmacy-service';
import { canManageSubscription } from '@/lib/dashboard-roles';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export function AccountMenu({ onDashboard }: { onDashboard: () => void }) {
  const { user, profile, signOut } = useAuth();
  const {data:workspaces=[]}=useQuery({queryKey:['workspaces',user?.id ?? '',false],queryFn:()=>WorkspaceService.listWorkspaces(user!.id,false),enabled:Boolean(user),refetchInterval:30000});
  const billing=workspaces.find(w=>w.role==='owner') ?? workspaces.find(w=>canManageSubscription(w.role,w.access?.permissions));
  if (!user) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Open account menu"
        className="flex items-center gap-2 rounded-full border border-slate-200 bg-white p-1.5 pr-3 text-sm font-semibold text-slate-700"
      >
        <span className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-full bg-blue-50 text-blue-600">
          {profile?.avatar_url ? (
            <img src={profile.avatar_url} alt="" className="h-full w-full object-cover" />
          ) : (
            <UserRound className="h-5 w-5" />
          )}
        </span>
        <span className="hidden sm:inline max-w-32 truncate">
          {profile?.full_name || "My account"}
        </span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel className="truncate">{user.email}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={onDashboard}>
          <LayoutDashboard /> My dashboard
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/account" hash="profile">
            <UserRound /> Profile / update details
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/account" hash="settings">
            <Settings /> Settings & password
          </Link>
        </DropdownMenuItem>
        {billing && <DropdownMenuItem asChild>
          <Link to="/account" hash={billing.role==='manager'?`subscription-${billing.id}`:'subscription'}>
            <CreditCard /> Subscription & upgrade
          </Link>
        </DropdownMenuItem>}
        <DropdownMenuItem onSelect={() => window.dispatchEvent(new Event("afyadawa:app-update"))}>
          <RefreshCw /> App updates & offline
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => void signOut()}>
          <LogOut /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
