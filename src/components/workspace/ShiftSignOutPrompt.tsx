import { useState } from 'react';
import type { Workspace } from '@/lib/pharmacy-types';
import type { Shift } from '@/lib/shifts';
import { CloseShiftModal } from './ShiftControl';
import { Modal, ghostBtn, primaryBtn } from './ws-ui';

export function ShiftSignOutPrompt({ shift, ws, error, onCancel, onSignOut }: {
  shift: Shift | null; ws: Workspace | null; error: string | null; onCancel: () => void; onSignOut: () => void;
}) {
  const [closing, setClosing] = useState(false);
  if (closing && shift && ws) return <CloseShiftModal ws={ws} userId={shift.user_id} shift={shift} mode="end" onClose={() => setClosing(false)} onClosed={onSignOut} />;
  return <Modal title="Sign out" onClose={onCancel}>
    <div className="space-y-4">
      <p className="text-sm">{error || 'You have an active shift. Would you like to end your shift before signing out?'}</p>
      <p className="text-xs text-slate-500">Keeping the shift open does not pause the timer. Closing the browser or losing connectivity does not end it.</p>
      <div className="flex flex-wrap gap-2">
        {shift && ws && <button className={primaryBtn} onClick={() => setClosing(true)}>End Shift and Sign Out</button>}
        <button className={ghostBtn} onClick={onSignOut}>Keep Shift Open and Sign Out</button>
        <button className={ghostBtn} onClick={onCancel}>Cancel</button>
      </div>
    </div>
  </Modal>;
}
