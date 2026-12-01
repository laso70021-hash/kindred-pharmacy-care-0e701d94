/** Encode microphone samples as bounded mono PCM; no browser speech/dictation service. */
export function voiceWav(samples: Float32Array, sampleRate: number): Uint8Array {
  if (
    sampleRate < 16000 ||
    sampleRate > 192000 ||
    !samples.length ||
    samples.length / sampleRate > 30.1
  )
    throw new Error("Invalid microphone recording.");
  const count = Math.min(480000, Math.floor((samples.length * 16000) / sampleRate));
  const bytes = new Uint8Array(44 + count * 2),
    view = new DataView(bytes.buffer);
  const word = (at: number, s: string) => {
    for (let i = 0; i < s.length; i++) bytes[at + i] = s.charCodeAt(i);
  };
  word(0, "RIFF");
  view.setUint32(4, bytes.length - 8, true);
  word(8, "WAVE");
  word(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, 16000, true);
  view.setUint32(28, 32000, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  word(36, "data");
  view.setUint32(40, count * 2, true);
  const ratio = sampleRate / 16000;
  for (let i = 0; i < count; i++) {
    const start = Math.floor(i * ratio),
      end = Math.max(start + 1, Math.floor((i + 1) * ratio));
    let sum = 0;
    for (let j = start; j < Math.min(end, samples.length); j++) sum += samples[j]!;
    const value = Math.max(-1, Math.min(1, sum / (end - start)));
    view.setInt16(44 + i * 2, Math.round(value * (value < 0 ? 32768 : 32767)), true);
  }
  return bytes;
}

export class VoiceTurnDetector {
  private frames: Float32Array[] = [];
  private pre: Float32Array[] = [];
  private silence = 0;
  private speech = 0;
  private duration = 0;
  private started = false;
  constructor(
    private sampleRate: number,
    private onStart: () => void,
    private onTurn: (samples: Float32Array) => void,
  ) {}
  push(frame: Float32Array) {
    const seconds = frame.length / this.sampleRate;
    const rms = Math.sqrt(frame.reduce((sum, x) => sum + x * x, 0) / frame.length);
    const voiced = rms > 0.014;
    if (!this.started) {
      this.pre.push(frame.slice());
      while (this.pre.reduce((n, x) => n + x.length, 0) > this.sampleRate * 0.25) this.pre.shift();
      this.speech = voiced ? this.speech + seconds : 0;
      if (this.speech < 0.1) return;
      this.started = true;
      this.frames = this.pre;
      this.pre = [];
      this.duration = this.frames.reduce((n, x) => n + x.length, 0) / this.sampleRate;
      this.onStart();
    } else {
      this.frames.push(frame.slice());
      this.duration += seconds;
    }
    this.silence = voiced ? 0 : this.silence + seconds;
    if (this.silence >= 0.8 || this.duration >= 29.8) {
      const frames = this.frames;
      const meaningful = this.duration - this.silence >= 0.2;
      this.frames = [];
      this.pre = [];
      this.silence = 0;
      this.speech = 0;
      this.duration = 0;
      this.started = false;
      if (meaningful) {
        const joined = new Float32Array(frames.reduce((n, x) => n + x.length, 0));
        let offset = 0;
        for (const x of frames) {
          joined.set(x, offset);
          offset += x.length;
        }
        this.onTurn(joined);
      }
    }
  }
}
