import { isShiftReportPath } from "@/lib/shift-report-link";
import { readOfflineIdentity } from "@/lib/offline-auth";
import { isNetworkFailure } from "@/lib/offline-sync";
import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { authRequest } from "@/lib/auth-request";
import { continuityRequest } from "@/lib/continuity";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    if (!navigator.onLine) {
      const saved = await readOfflineIdentity().catch(() => null);
      if (saved) return { user: saved.user };
      throw redirect({ to: "/auth" });
    }
    const recoverNetworkFailure = async () => {
      const status = await continuityRequest<{ backend: string; enabled: boolean }>("status").catch(
        () => null,
      );
      if (status?.enabled) throw redirect({ to: "/continuity" });
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (!sessionError && sessionData.session) return { user: sessionData.session.user };
      if (sessionError && !isNetworkFailure(sessionError)) throw redirect({ to: "/auth" });
      const saved = await readOfflineIdentity().catch(() => null);
      if (saved) return { user: saved.user };
      throw redirect({ to: "/auth" });
    };
    let result: Awaited<ReturnType<typeof supabase.auth.getUser>>;
    try {
      result = await authRequest(supabase.auth.getUser(), 6000);
    } catch (error) {
      if (isNetworkFailure(error)) return recoverNetworkFailure();
      throw redirect({ to: "/auth" });
    }
    const { data, error } = result;
    if (error && isNetworkFailure(error)) return recoverNetworkFailure();
    if (!data.user) {
      const path = window.location.pathname + window.location.search + window.location.hash;
      if (isShiftReportPath(path)) sessionStorage.setItem("afyadawa-shift-return", path);
      throw redirect({ to: "/auth" });
    }
    return { user: data.user };
  },
  component: () => <Outlet />,
});
