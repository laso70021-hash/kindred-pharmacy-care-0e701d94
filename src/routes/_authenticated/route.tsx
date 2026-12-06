import { isShiftReportPath } from '@/lib/shift-report-link';
import { readOfflineIdentity } from '@/lib/offline-auth';
import { isNetworkFailure } from '@/lib/offline-sync';
import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { cloudhike } from "@/lib/cloudhike-browser-client";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    if(!navigator.onLine){const saved=await readOfflineIdentity().catch(()=>null);if(saved)return {user:saved.user};throw redirect({to:'/auth'});}
    const { data,error } = await cloudhike.auth.getUser();
    if(error&&isNetworkFailure(error)){const saved=await readOfflineIdentity().catch(()=>null);if(saved)return {user:saved.user};}
    if(error) throw error;
    if (!data.user) {
      const path=window.location.pathname+window.location.search+window.location.hash;
      if(isShiftReportPath(path))sessionStorage.setItem('afyadawa-shift-return',path);
      throw redirect({ to: "/auth" });
    }
    return { user: data.user };
  },
  component: () => <Outlet />,
});
