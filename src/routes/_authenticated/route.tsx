import { isShiftReportPath } from '@/lib/shift-report-link';
import { readOfflineIdentity } from '@/lib/offline-auth';
import { isNetworkFailure } from '@/lib/offline-sync';
import { createFileRoute, Outlet, redirect, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { cloudhike } from "@/lib/cloudhike-browser-client";

class SessionVerificationError extends Error {}

function SessionRecovery({ error }: ErrorComponentProps) {
  const router = useRouter();
  if (!(error instanceof SessionVerificationError)) throw error;
  return (
    <main role="alert" className="min-h-screen flex flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="font-bold text-lg">We couldn’t verify your sign-in</h1>
      <p className="text-sm text-slate-600">Check your connection and retry to open this page.</p>
      <div className="flex items-center gap-4">
        <button className="rounded-lg bg-blue-600 px-4 py-2 text-white" onClick={() => void router.invalidate()}>
          Try again
        </button>
        <a href="/auth" className="text-blue-700 underline">Sign in</a>
      </div>
    </main>
  );
}

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  errorComponent: SessionRecovery,
  beforeLoad: async () => {
    if(!navigator.onLine){const saved=await readOfflineIdentity().catch(()=>null);if(saved)return {user:saved.user};throw redirect({to:'/auth'});}
    const { data,error } = await cloudhike.auth.getUser();
    if(error&&isNetworkFailure(error)){const saved=await readOfflineIdentity().catch(()=>null);if(saved)return {user:saved.user};}
    if ((error as { code?: string } | null)?.code === "AUTH_REJECTED")
      throw redirect({ to: "/auth" });
    if (error) throw new SessionVerificationError("Session verification failed", { cause: error });
    if (!data.user) {
      const path=window.location.pathname+window.location.search+window.location.hash;
      if(isShiftReportPath(path))sessionStorage.setItem('afyadawa-shift-return',path);
      throw redirect({ to: "/auth" });
    }
    return { user: data.user };
  },
  component: () => <Outlet />,
});
