import { clearOfflineIdentity, readOfflineIdentity, saveOfflineIdentity } from "@/lib/offline-auth";
import { isNetworkFailure } from "@/lib/offline-sync";
import { createContext, useCallback, useContext, useEffect, useState, lazy, Suspense, type ReactNode } from "react";
import { useNavigate, useRouter } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { ShiftService } from "@/lib/shift-service";
const ShiftSignOutPrompt = lazy(() => import("@/components/workspace/ShiftSignOutPrompt").then(m => ({default:m.ShiftSignOutPrompt})));
import type { Shift } from "@/lib/shifts";
import type { Workspace } from "@/lib/pharmacy-types";
import type { UserProfile, UserRole } from "@/lib/pharmacy-types";

interface AuthContextType {
  user: User | null;
  session: Session | null;
  profile: UserProfile | null;
  isSuperAdmin: boolean;
  isLoading: boolean;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  session: null,
  profile: null,
  isSuperAdmin: false,
  isLoading: true,
  signOut: async () => {},
  refreshProfile: async () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  // Which user the loaded profile/roles belong to; until it matches, roles are still loading.
  const [profileUserId, setProfileUserId] = useState<string | null>(null);
  const isLoading = initialLoading || (user !== null && profileUserId !== user.id);

  const loadProfile = useCallback(async (currentUser: User | null) => {
    if (!currentUser) {
      setProfile(null);
      setIsSuperAdmin(false);
      setProfileUserId(null);
      return;
    }
    if (!navigator.onLine) {
      const saved = await readOfflineIdentity().catch(() => null);
      if (saved?.user.id === currentUser.id) {
        setProfile(saved.profile);
        setIsSuperAdmin(saved.isSuperAdmin);
      }
      setProfileUserId(currentUser.id);
      return;
    }
    const [{ data: row, error: profileError }, { data: roleRows, error: roleError }] =
      await Promise.all([
        supabase.from("profiles").select("*").eq("id", currentUser.id).maybeSingle(),
        supabase.from("user_roles").select("role").eq("user_id", currentUser.id),
      ]);
    if (isNetworkFailure(profileError) || isNetworkFailure(roleError)) {
      const saved = await readOfflineIdentity().catch(() => null);
      if (saved?.user.id === currentUser.id) {
        setProfile(saved.profile);
        setIsSuperAdmin(saved.isSuperAdmin);
        setProfileUserId(currentUser.id);
        return;
      }
    }
    const roles = (roleRows ?? []).map((r) => r.role as UserRole);
    const admin = roles.includes("super_admin");
    setIsSuperAdmin(admin);
    const nextProfile: UserProfile = {
      id: currentUser.id,
      email: row?.email || currentUser.email || "",
      full_name:
        row?.full_name ||
        (currentUser.user_metadata?.["full_name"] as string | undefined) ||
        "User",
      ...(row?.phone ? { phone: row.phone } : {}),
      ...(row?.avatar_url ? { avatar_url: row.avatar_url } : {}),
      system_role: admin ? "super_admin" : roles[0] || "pharmacy_owner",
      is_super_admin: admin,
      created_at: row?.created_at || currentUser.created_at,
    };
    setProfile(nextProfile);
    setProfileUserId(currentUser.id);
    if (!profileError && !roleError)
      void saveOfflineIdentity(currentUser, nextProfile, admin).catch(() => {});
  }, []);

  useEffect(() => {
    let active = true;
    let knownUserId: string | undefined;
    const { data: sub } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!active || (!navigator.onLine && event !== "SIGNED_OUT")) return;
      if (event === "SIGNED_OUT") {
        void clearOfflineIdentity(knownUserId).catch(() => {});
        knownUserId = undefined;
        void queryClient.cancelQueries();
        queryClient.clear();
      }
      if (nextSession) knownUserId = nextSession.user.id;
      setSession(nextSession);
      setUser(nextSession?.user ?? null);
      if (
        event === "SIGNED_IN" ||
        event === "SIGNED_OUT" ||
        event === "USER_UPDATED" ||
        event === "TOKEN_REFRESHED"
      ) {
        // Defer Supabase calls out of the auth callback.
        setTimeout(() => {
          void loadProfile(nextSession?.user ?? null);
          void router.invalidate();
          if (event !== "SIGNED_OUT") void queryClient.invalidateQueries();
        }, 0);
      }
    });

    const initialise = async () => {
      try {
        if (!navigator.onLine) {
          const saved = await readOfflineIdentity().catch(() => null);
          if (active && saved) {
            knownUserId = saved.user.id;
            setUser(saved.user);
            setProfile(saved.profile);
            setIsSuperAdmin(saved.isSuperAdmin);
            setProfileUserId(saved.user.id);
          }
          return;
        }
        const { data } = await supabase.auth.getSession();
        if (!active) return;
        knownUserId = data.session?.user.id;
        setSession(data.session);
        setUser(data.session?.user ?? null);
        await loadProfile(data.session?.user ?? null);
      } finally {
        if (active) setInitialLoading(false);
      }
    };
    void initialise();
    const reconnect = () => {
      void supabase.auth.getSession().then(async ({ data }) => {
        if (!active) return;
        knownUserId = data.session?.user.id;
        setSession(data.session);
        setUser(data.session?.user ?? null);
        await loadProfile(data.session?.user ?? null);
        void router.invalidate();
        void queryClient.invalidateQueries();
      });
    };
    window.addEventListener("online", reconnect);

    return () => {
      active = false;
      sub.subscription.unsubscribe();
      window.removeEventListener("online", reconnect);
    };
  }, [loadProfile, queryClient, router]);

  const [shiftSignOut, setShiftSignOut] = useState<{shift: Shift | null; ws: Workspace | null; error: string | null} | null>(null);
  const performSignOut = useCallback(async () => {
    setShiftSignOut(null);
    await queryClient.cancelQueries();
    queryClient.clear();
    await clearOfflineIdentity(user?.id).catch(() => {});
    await supabase.auth.signOut({ scope: navigator.onLine ? "global" : "local" });
    setUser(null);
    setSession(null);
    setProfile(null);
    setIsSuperAdmin(false);
    setProfileUserId(null);
    navigate({ to: "/auth", replace: true });
  }, [navigate, queryClient, user?.id]);

  const signOut = useCallback(async () => {
    try {
      if (!navigator.onLine) throw new Error('You are offline. An active shift could not be verified. Signing out will leave any recorded shift open.');
      const active = await ShiftService.currentForSignOut();
      if (active) {
        const ws: Workspace = { id:active.shift.pharmacy_id,name:active.business,business_type:active.business_type,city:null,role:'cashier',status:'active',plan_name:'',plan_slug:'',limits:{max_branches:0,max_employees:0},trial_ends_at:null,subscription_ends_at:null };
        setShiftSignOut({shift:active.shift,ws,error:null}); return;
      }
      await performSignOut();
    } catch (err) {
      setShiftSignOut({shift:null,ws:null,error:err instanceof Error ? err.message : 'Unable to verify shift status. Signing out will leave any recorded shift open.'});
    }
  }, [performSignOut]);

  const refreshProfile = useCallback(async () => {
    await loadProfile(user);
  }, [loadProfile, user]);

  return (
    <AuthContext.Provider
      value={{ user, session, profile, isSuperAdmin, isLoading, signOut, refreshProfile }}
    >
      {children}
      {shiftSignOut && <Suspense fallback={<p role="status">Loading shift sign-out options…</p>}><ShiftSignOutPrompt {...shiftSignOut} onCancel={() => setShiftSignOut(null)} onSignOut={() => void performSignOut()} /></Suspense>}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
