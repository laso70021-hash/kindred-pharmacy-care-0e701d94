import { nativeBootstrap } from '@/lib/native-auth-bootstrap';
import { authStartupRead } from '@/lib/auth-startup';
import { onRoleChange, ROLE_REFRESH_INTERVAL_MS } from '@/lib/role-refresh';
import { clearOfflineIdentity, readOfflineIdentity, saveOfflineIdentity } from "@/lib/offline-auth";
import { isNetworkFailure } from "@/lib/offline-sync";
import { createContext, useCallback, useContext, useEffect, useState, useRef, type ReactNode } from "react";
import { toast } from "sonner";
import { useNavigate, useRouter } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import type { Session, User } from "@/lib/cloudhike-client.types";
import { cloudhike } from "@/lib/cloudhike-browser-client";
import { preferredDashboardAfterChange, type DashboardRoleStamp } from '@/lib/dashboard-roles';
import type { UserProfile, UserRole } from "@/lib/pharmacy-types";

interface AuthContextType {
  user: User | null;
  session: Session | null;
  profile: UserProfile | null;
  isSuperAdmin: boolean;
  isLoading: boolean;
  authError: string | null;
  retryAuth: () => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  session: null,
  profile: null,
  isSuperAdmin: false,
  isLoading: true,
  authError: null,
  retryAuth: async () => {},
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
  const [authError, setAuthError] = useState<string | null>(null);
  const retryRef = useRef<() => Promise<void>>(async () => {});
  const retryAuth = useCallback(() => retryRef.current(), []);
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
      const saved = await authStartupRead(readOfflineIdentity(), 6000).catch(() => null);
      if (saved?.user.id === currentUser.id) {
        setProfile(saved.profile);
        setIsSuperAdmin(saved.isSuperAdmin);
      }
      setProfileUserId(currentUser.id);
      return;
    }
    const bootstrap = nativeBootstrap(currentUser.id);
    const [{ data: row, error: profileError }, { data: roleRows, error: roleError }] = bootstrap
      ? [{ data: bootstrap.profile, error: null }, { data: bootstrap.roles.map(role => ({ role })), error: null }]
      : await authStartupRead(Promise.all([
        cloudhike.from("profiles").select("*").eq("id", currentUser.id).maybeSingle(),
        cloudhike.from("user_roles").select("role").eq("user_id", currentUser.id),
      ]));
    if (isNetworkFailure(profileError) || isNetworkFailure(roleError)) {
      const saved = await authStartupRead(readOfflineIdentity(), 6000).catch(() => null);
      if (saved?.user.id === currentUser.id) {
        setProfile(saved.profile);
        setIsSuperAdmin(saved.isSuperAdmin);
        setProfileUserId(currentUser.id);
        return;
      }
    }
    if (profileError || roleError) throw new Error('Your account permissions could not be verified. Try again.');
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
    let hydrationRevision = 0;
    let knownUserId: string | undefined;
    const { data: sub } = cloudhike.auth.onAuthStateChange((event, nextSession) => {
      if (!active || (!navigator.onLine && event !== "SIGNED_OUT")) return;
      const eventRevision = ++hydrationRevision;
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
        event === "INITIAL_SESSION" ||
        event === "SIGNED_IN" ||
        event === "SIGNED_OUT" ||
        event === "USER_UPDATED" ||
        event === "TOKEN_REFRESHED"
      ) {
        // Defer CloudHike calls out of the auth callback.
        setTimeout(() => {
          if (!active) return;
          void loadProfile(nextSession?.user ?? null).then(() => {
            if (active && eventRevision === hydrationRevision) { setAuthError(null); setInitialLoading(false); }
          }).catch(() => {
            if (active && eventRevision === hydrationRevision) { setAuthError('Your sign-in and account permissions could not be verified. Try again.'); setInitialLoading(false); }
          });
          void router.invalidate();
          if (event !== "SIGNED_OUT") void queryClient.invalidateQueries();
        }, 0);
      }
    });

    let initialising: Promise<void> | null = null;
    const initialise = (): Promise<void> => {
      if (initialising) return initialising;
      setAuthError(null);
      setInitialLoading(true);
      const revision = hydrationRevision;
      initialising = (async () => {
        try {
          if (!navigator.onLine) {
            const saved = await authStartupRead(readOfflineIdentity(), 6000).catch(() => null);
            if (active && saved) {
              knownUserId = saved.user.id;
              setUser(saved.user);
              setProfile(saved.profile);
              setIsSuperAdmin(saved.isSuperAdmin);
              setProfileUserId(saved.user.id);
            }
            return;
          }
          const { data, error } = await authStartupRead(cloudhike.auth.getSession());
          if (!active || revision !== hydrationRevision) return;
          if (error) throw error;
          knownUserId = data.session?.user.id;
          setSession(data.session);
          setUser(data.session?.user ?? null);
          await loadProfile(data.session?.user ?? null);
        } catch {
          if (active && revision === hydrationRevision) setAuthError('Your sign-in and account permissions could not be verified. Try again.');
        } finally {
          initialising = null;
          if (active) setInitialLoading(false);
        }
      })();
      return initialising;
    };
    retryRef.current = initialise;
    void initialise();
    const reconnect = () => {
      void initialise().then(() => {
        if (!active) return;
        void router.invalidate();
        void queryClient.invalidateQueries();
      });
    };
    window.addEventListener("online", reconnect);

    return () => {
      active = false;
      if (retryRef.current === initialise) retryRef.current = async () => {};
      sub.subscription.unsubscribe();
      window.removeEventListener("online", reconnect);
    };
  }, [loadProfile, queryClient, router]);

  // Role changes are database changes, not Auth events. Revalidate the same signed-in identity.
  const roleStamp = useRef<{userId:string;value:string}|null>(null);
  const latestProfile = useRef(profile);latestProfile.current=profile;
  useEffect(() => {
    if (!user || isLoading || authError) return;
    let stopped=false, busy=false, requested=false;
    const check=async()=>{
      if(stopped||busy||!navigator.onLine||document.visibilityState==='hidden')return;
      busy=true;
      try {
        const {PharmacyService}=await import("@/lib/pharmacy-service");
        const value=await PharmacyService.dashboardRoleStamp();if(stopped)return;
        const previous=roleStamp.current;roleStamp.current={userId:user.id,value};
        const next=JSON.parse(value) as DashboardRoleStamp;
        const admin=next.roles.includes('super_admin');
        if((previous?.userId===user.id && previous.value!==value) || (latestProfile.current?.id===user.id && latestProfile.current.is_super_admin!==admin)){
          const current=latestProfile.current;
          setIsSuperAdmin(admin);
          if(current?.id===user.id){
            const selected=new URLSearchParams(window.location.search).get('id');
            const membership=next.memberships.find(m=>m.business===selected&&m.active&&m.employment!=='inactive') ?? next.memberships.find(m=>m.active&&m.employment!=='inactive');
            const updated={...current,is_super_admin:admin,system_role:(admin?'super_admin':next.roles.find(r=>r!=='super_admin') ?? membership?.role ?? 'pharmacist') as UserRole};
            setProfile(updated);
            // A blocked offline database must not keep revoked online privileges on screen.
            void clearOfflineIdentity(user.id).then(()=>stopped?undefined:saveOfflineIdentity(user,updated,admin)).catch(()=>{});
          }
          await queryClient.cancelQueries();if(stopped)return;queryClient.clear();await router.invalidate();if(stopped)return;
          const currentId=new URLSearchParams(window.location.search).get('id');
          const preferred=preferredDashboardAfterChange(previous?.userId===user.id?JSON.parse(previous.value) as DashboardRoleStamp:next,next,currentId);
          if(next.roles.includes('super_admin'))void navigate({to:'/admin',replace:true});
          else if(['/admin','/account','/auth'].includes(window.location.pathname) || (currentId && preferred!==currentId))void navigate({to:'/pharmacy',search:preferred?{id:preferred}:{},replace:true});
        }
      } catch { /* Keep the current identity; server RLS remains authoritative on failed checks. */ }
      finally {busy=false;if(requested&&!stopped){requested=false;void check();}}
    };
    void check();const timer=setInterval(()=>void check(),ROLE_REFRESH_INTERVAL_MS);
    const unsubscribeRoles=onRoleChange(()=>{if(busy)requested=true;else void check();});
    const resume=()=>void check();window.addEventListener('focus',resume);window.addEventListener('online',resume);document.addEventListener('visibilitychange',resume);
    return()=>{stopped=true;clearInterval(timer);unsubscribeRoles();window.removeEventListener('focus',resume);window.removeEventListener('online',resume);document.removeEventListener('visibilitychange',resume);};
  },[user?.id,isLoading,authError,navigate,queryClient,router]);

  const signingOut = useRef(false);
  const signOut = useCallback(async () => {
    if (signingOut.current) return;
    signingOut.current = true;
    try {
      if (!navigator.onLine) throw new Error('Reconnect to sign out and pause your shift.');
      const result = await cloudhike.auth.signOut({ scope: "global" });
      if (result.error) throw result.error;
      await queryClient.cancelQueries();
      queryClient.clear();
      await clearOfflineIdentity(user?.id).catch(() => {});
      setUser(null); setSession(null); setProfile(null);
      setIsSuperAdmin(false); setProfileUserId(null);
      navigate({ to: "/auth", replace: true });
    } catch (err) {
      toast.error('Sign-out could not be completed', {
        description: err instanceof Error ? err.message : 'Try again to pause your shift and sign out.',
      });
    } finally {
      signingOut.current = false;
    }
  }, [navigate, queryClient, user?.id]);

  const refreshProfile = useCallback(async () => {
    await loadProfile(user);
  }, [loadProfile, user]);

  return (
    <AuthContext.Provider
      value={{ user, session, profile, isSuperAdmin, isLoading, authError, retryAuth, signOut, refreshProfile }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
