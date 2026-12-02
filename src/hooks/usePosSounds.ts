import { useEffect, useRef } from "react";

/** Optional POS feedback: blocked or unavailable audio never interrupts a sale. */
export function usePosSounds() {
  const clips = useRef<Partial<Record<"add" | "charge", HTMLAudioElement>>>({});
  useEffect(
    () => () => {
      for (const clip of Object.values(clips.current)) {
        clip.pause();
        clip.src = "";
      }
      clips.current = {};
    },
    [],
  );
  return (event: "add" | "charge") => {
    try {
      const clip = (clips.current[event] ??= new Audio(
        event === "add" ? "/audio/pos-add-to-cart.mp3" : "/audio/pos-charge.mp3",
      ));
      clip.currentTime = 0;
      void clip.play().catch(() => {});
    } catch {
      /* Browser audio support and autoplay policy must not block checkout. */
    }
  };
}
