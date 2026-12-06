import { useEffect, useRef, useState } from 'react';
import { createPosSoundPlayer, type PosSound } from '@/lib/pos-sound';

const preference = 'afyadawa:pos-sounds:v1';
export function usePosSound() {
  const [enabled, setEnabled] = useState(() => {
    try { return localStorage.getItem(preference) !== 'off'; } catch { return true; }
  });
  const enabledRef = useRef(enabled);
  const mounted = useRef(true);
  const player = useRef<ReturnType<typeof createPosSoundPlayer> | null>(null);
  if (!player.current) player.current = createPosSoundPlayer();
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; player.current?.close(); };
  }, []);
  const play = (kind: PosSound) => enabledRef.current && mounted.current ? player.current!.play(kind) : Promise.resolve(false);
  return {
    enabled,
    play,
    prepare: () => { if (enabledRef.current && mounted.current) void player.current!.prepare(); },
    test: () => play('test'),
    toggle: () => {
      const next = !enabledRef.current;
      enabledRef.current = next;
      setEnabled(next);
      try { localStorage.setItem(preference, next ? 'on' : 'off'); } catch { /* Keep the preference for this visit. */ }
      if (next) void play('test'); else player.current!.close();
    },
  };
}
