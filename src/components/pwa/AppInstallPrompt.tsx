import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { usePosMode } from "@/lib/pos-mode";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

type InstallEvent = Event & {
  prompt: () => Promise<{ outcome: "accepted" | "dismissed" }>;
};
const DISMISSED = "afyadawa:install-dismissed-until";
const WEEK = 7 * 24 * 60 * 60 * 1000;

export function AppInstallPrompt({ enabled }: { enabled: boolean }) {
  const posMode = usePosMode();
  const [offer, setOffer] = useState<InstallEvent | null>(null);
  const [ios, setIos] = useState(false);
  const [hidden, setHidden] = useState(true);
  const [installed, setInstalled] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const standalone = window.matchMedia?.("(display-mode: standalone)");
    const isInstalled = () =>
      Boolean(
        standalone?.matches || (navigator as Navigator & { standalone?: boolean }).standalone,
      );
    setInstalled(isInstalled());
    setIos(
      /iPad|iPhone|iPod/.test(navigator.userAgent) ||
        (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1),
    );
    try {
      setHidden(Number(localStorage.getItem(DISMISSED) || 0) > Date.now());
    } catch {
      setHidden(false);
    }
    const capture = (event: Event) => {
      if (!("prompt" in event) || typeof event.prompt !== "function" || isInstalled()) return;
      event.preventDefault();
      setOffer(event as InstallEvent);
    };
    const completed = () => {
      setInstalled(true);
      setOffer(null);
    };
    const changed = () => setInstalled(isInstalled());
    window.addEventListener("beforeinstallprompt", capture);
    window.addEventListener("appinstalled", completed);
    standalone?.addEventListener("change", changed);
    return () => {
      window.removeEventListener("beforeinstallprompt", capture);
      window.removeEventListener("appinstalled", completed);
      standalone?.removeEventListener("change", changed);
    };
  }, []);

  const dismiss = () => {
    setHidden(true);
    try {
      localStorage.setItem(DISMISSED, String(Date.now() + WEEK));
    } catch {
      /* Device storage may be unavailable. */
    }
  };
  const install = async () => {
    if (!offer) return;
    const event = offer;
    setOffer(null); // Browser install events can only be used once.
    try {
      const choice = await event.prompt();
      if (choice.outcome === "accepted") setInstalled(true);
      else dismiss();
    } catch {
      setError("Installation could not open. Use your browser menu to install AfyaDawa.");
    }
  };

  return (
    <Dialog
      open={enabled && !posMode && !installed && !hidden && Boolean(offer || ios || error)}
      onOpenChange={(open) => {
        if (!open) dismiss();
      }}
    >
      <DialogContent className="max-w-sm rounded-2xl p-6 w-[calc(100%_-_2rem)]">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
          <Download aria-hidden="true" />
        </div>
        <DialogTitle>Install AfyaDawa</DialogTitle>
        <DialogDescription>
          Open your business workspace directly from your home screen or desktop.
        </DialogDescription>
        {ios && !offer && (
          <p className="text-sm text-slate-600">
            In Safari, tap Share, then Add to Home Screen and confirm Add.
          </p>
        )}
        {error && (
          <p role="alert" className="text-sm text-rose-700">
            {error}
          </p>
        )}
        <div className="flex gap-3 justify-end">
          <button className="rounded-lg border px-4 py-2 text-sm font-semibold" onClick={dismiss}>
            Not now
          </button>
          {offer && (
            <button
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white"
              onClick={() => void install()}
            >
              Install app
            </button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
