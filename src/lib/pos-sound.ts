export type PosSound = 'add' | 'remove' | 'success' | 'pending' | 'error' | 'test';
const notes: Record<PosSound, number[]> = {
  add: [1046], remove: [523], success: [784, 1046, 1318],
  pending: [659, 523], error: [220, 180], test: [880, 1046],
};

/** Bundled POS audio clips with local tone fallbacks. */
export function createPosSoundPlayer() {
  let context: AudioContext | null = null;
  const buffers = new Map<string, Promise<AudioBuffer | null>>();
  const files = {add:'/sounds/pos/product-to-cart.mp3',success:'/sounds/pos/charge.mp3'};
  async function load(current: AudioContext, path: string) {
    let pending = buffers.get(path);
    if (!pending) {
      pending = (async () => {
        try {
          const response = await fetch(path, {cache:'force-cache'});
          if (!response.ok) return null;
          return await current.decodeAudioData(await response.arrayBuffer());
        } catch { return null; }
      })();
      buffers.set(path,pending);
    }
    const buffer = await pending;
    if (!buffer && buffers.get(path) === pending) buffers.delete(path);
    return buffer;
  }
  async function ready() {
    try {
      if (typeof window === 'undefined') return null;
      const Audio = window.AudioContext ?? (window as Window & {webkitAudioContext?: typeof AudioContext}).webkitAudioContext;
      if (!Audio) return null;
      if (!context || context.state === 'closed') context = new Audio();
      const current = context;
      // Called during the product/charge/toggle gesture, before asynchronous work.
      if (current.state !== 'running') await current.resume();
      return context === current && current.state === 'running' ? current : null;
    } catch { return null; }
  }
  return {
    async prepare() {
      const current = await ready();
      if (current) for (const path of Object.values(files)) void load(current,path);
      return current !== null;
    },
    async play(kind: PosSound) {
      const current = await ready();
      if (!current || context !== current || current.state !== 'running') return false;
      try {
        const paths = kind === 'test' ? [files.add,files.success] : kind === 'add' ? [files.add] : kind === 'success' ? [files.success] : [];
        if (paths.length) {
          const decoded = await Promise.all(paths.map(path=>load(current,path)));
          if (context !== current || current.state !== 'running') return false;
          if (decoded.every((buffer):buffer is AudioBuffer=>buffer !== null)) {
            let at = current.currentTime;
            for (const buffer of decoded) {
              const source = current.createBufferSource();
              source.buffer = buffer;
              source.connect(current.destination);
              source.onended = () => source.disconnect();
              source.start(at);
              at += buffer.duration + 0.12;
            }
            return true;
          }
        }
        for (const [index, frequency] of notes[kind].entries()) {
          const oscillator = current.createOscillator();
          const gain = current.createGain();
          const start = current.currentTime + index * 0.085;
          oscillator.type = 'sine';
          oscillator.frequency.setValueAtTime(frequency, start);
          gain.gain.setValueAtTime(0.0001, start);
          gain.gain.linearRampToValueAtTime(0.12, start + 0.006);
          gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.07);
          oscillator.connect(gain);
          gain.connect(current.destination);
          oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
          oscillator.start(start);
          oscillator.stop(start + 0.075);
        }
        return true;
      } catch { return false; }
    },
    close() {
      const previous = context;
      context = null;
      buffers.clear();
      try { if (previous && previous.state !== 'closed') void previous.close().catch(() => {}); } catch { /* Audio must not interrupt the till. */ }
    },
  };
}

