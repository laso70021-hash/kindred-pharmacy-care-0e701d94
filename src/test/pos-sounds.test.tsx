import { renderHook, act, cleanup } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { usePosSounds } from "@/hooks/usePosSounds";
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
it("uses the supplied event-specific sounds, restarts repeated clicks and stops on leaving POS", () => {
  const clips: FakeAudio[] = [];
  class FakeAudio {
    currentTime = 5;
    play = vi.fn().mockResolvedValue(undefined);
    pause = vi.fn();
    constructor(public src: string) {
      clips.push(this);
    }
  }
  vi.stubGlobal("Audio", FakeAudio);
  const hook = renderHook(() => usePosSounds());
  act(() => hook.result.current("add"));
  expect(clips[0]?.src).toBe("/audio/pos-add-to-cart.mp3");
  expect(clips[0]?.currentTime).toBe(0);
  act(() => hook.result.current("add"));
  expect(clips).toHaveLength(1);
  expect(clips[0]?.play).toHaveBeenCalledTimes(2);
  act(() => hook.result.current("charge"));
  expect(clips[1]?.src).toBe("/audio/pos-charge.mp3");
  hook.unmount();
  expect(clips.every((clip) => clip.src === "" && clip.pause.mock.calls.length === 1)).toBe(true);
});
it("does not throw when browser audio is blocked or unsupported", async () => {
  class BlockedAudio {
    currentTime = 0;
    src = "";
    pause() {}
    play() {
      return Promise.reject(new Error("Autoplay blocked"));
    }
  }
  vi.stubGlobal("Audio", BlockedAudio);
  const hook = renderHook(() => usePosSounds());
  await act(async () => {
    expect(() => hook.result.current("charge")).not.toThrow();
  });
});
