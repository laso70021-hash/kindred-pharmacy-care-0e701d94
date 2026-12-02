import { useState } from "react";
import { LogOut } from "lucide-react";
import { Modal, ghostBtn, primaryBtn } from "./ws-ui";

export function PosExitButton({
  hasCart,
  busy,
  onExit,
}: {
  hasCart: boolean;
  busy: boolean;
  onExit: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  return (
    <>
      <button
        type="button"
        className={ghostBtn}
        disabled={busy}
        onClick={() => (hasCart ? setConfirming(true) : onExit())}
      >
        <LogOut className="h-3.5 w-3.5" aria-hidden="true" /> Exit POS
      </button>
      {confirming && (
        <Modal title="Leave POS?" onClose={() => setConfirming(false)}>
          <p className="text-sm text-slate-600">
            Your current cart has not been charged. Leaving POS will discard this cart.
          </p>
          <div className="flex justify-end gap-2">
            <button type="button" className={ghostBtn} onClick={() => setConfirming(false)}>
              Keep selling
            </button>
            <button type="button" className={primaryBtn} disabled={busy} onClick={onExit}>
              Discard cart &amp; exit
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
