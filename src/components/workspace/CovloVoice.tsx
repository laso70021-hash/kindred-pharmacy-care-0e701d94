import { useEffect, useRef, useState } from "react";
import { AudioLines, MicOff } from "lucide-react";
import { toast } from "sonner";
import {
  prepareCovloVoice,
  speakCovloVoice,
  transcribeCovloVoice,
} from "@/lib/covlo-voice.functions";
import { voiceWav, VoiceTurnDetector } from "@/lib/covlo-voice";

type Props = {
  pharmacyId: string;
  branchId: string | null;
  threadId: string | null;
  language: "en" | "sw";
  disabled: boolean;
  resetKey: number;
  onThread: (id: string) => void;
  onTurn: (text: string, language: "en" | "sw") => Promise<boolean>;
};
export function CovloVoice(props: Props) {
  const [status, setStatus] = useState("");
  const live = useRef(props);
  live.current = props;
  const session = useRef<
    | {
        generation: number;
        stream: MediaStream;
        context: AudioContext;
        node: AudioWorkletNode;
        url: string;
        threadId: string;
        language: "en" | "sw";
        audio?: HTMLAudioElement;
        audioUrl?: string;
        processing: boolean;
        queued?: Float32Array;
      }
    | undefined
  >(undefined);
  const starting = useRef(false);
  const epoch = useRef(0);
  const stop = () => {
    epoch.current++;
    const s = session.current;
    session.current = undefined;
    if (s) {
      s.generation++;
      s.stream.getTracks().forEach((t) => t.stop());
      s.node.port.onmessage = null;
      s.node.disconnect();
      void s.context.close();
      URL.revokeObjectURL(s.url);
      s.audio?.pause();
      if (s.audioUrl) URL.revokeObjectURL(s.audioUrl);
    }
    setStatus("");
  };
  useEffect(() => () => stop(), []);
  useEffect(() => {
    stop();
  }, [props.resetKey, props.pharmacyId, props.branchId, props.language]);
  useEffect(() => {
    const offline = () => stop();
    window.addEventListener("offline", offline);
    return () => window.removeEventListener("offline", offline);
  }, []);
  const process = async (samples: Float32Array) => {
    const s = session.current;
    if (!s) return;
    if (s.processing) {
      s.queued = samples;
      return;
    }
    s.processing = true;
    const generation = s.generation;
    const current = () => session.current === s && generation === s.generation;
    try {
      setStatus("Understanding…");
      const bytes = voiceWav(samples, s.context.sampleRate);
      let raw = "";
      for (let i = 0; i < bytes.length; i += 8192)
        raw += String.fromCharCode(...bytes.subarray(i, i + 8192));
      const { text } = await transcribeCovloVoice({
        data: {
          pharmacyId: live.current.pharmacyId,
          branchId: live.current.branchId,
          threadId: s.threadId,
          language: s.language,
          audio: btoa(raw),
        },
      });
      if (!current()) return;
      if (!text) {
        setStatus("Listening…");
        return;
      }
      setStatus("Thinking…");
      const ok = await live.current.onTurn(text, s.language);
      if (!current() || !ok) return;
      setStatus("Preparing speech…");
      const spoken = await speakCovloVoice({
        data: {
          pharmacyId: live.current.pharmacyId,
          branchId: live.current.branchId,
          threadId: s.threadId,
          language: s.language,
        },
      });
      if (!current()) return;
      if (s.audioUrl) URL.revokeObjectURL(s.audioUrl);
      const binary = atob(spoken.audio),
        audioBytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
      s.audioUrl = URL.createObjectURL(new Blob([audioBytes], { type: spoken.mimeType }));
      s.audio = new Audio(s.audioUrl);
      s.audio.onended = () => {
        if (current()) setStatus("Listening…");
      };
      await s.audio.play();
      if (current()) setStatus("Speaking · interrupt anytime");
    } catch (error) {
      if (current()) {
        toast.error(error instanceof Error ? error.message : "Voice is unavailable.");
        stop();
      }
    } finally {
      s.processing = false;
      if (session.current === s) {
        const queued = s.queued;
        delete s.queued;
        if (queued) void process(queued);
        else if (!s.audio || s.audio.paused) setStatus("Listening…");
      }
    }
  };
  const start = async () => {
    if (starting.current || session.current) return;
    starting.current = true;
    const token = ++epoch.current;
    let stream: MediaStream | undefined, context: AudioContext | undefined, url: string | undefined;
    try {
      if (!navigator.mediaDevices?.getUserMedia || !window.AudioContext)
        throw new Error("Voice needs a microphone and a secure browser connection.");
      setStatus("Connecting…");
      const prepared = await prepareCovloVoice({
        data: { pharmacyId: props.pharmacyId, branchId: props.branchId, threadId: props.threadId },
      });
      if (token !== epoch.current) return;
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: false,
      });
      if (token !== epoch.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      context = new AudioContext();
      await context.resume();
      url = URL.createObjectURL(
        new Blob(
          [
            `class CovloCapture extends AudioWorkletProcessor { constructor(){ super(); this.buffer=new Float32Array(1024); this.offset=0; } process(inputs,outputs) { const input=inputs[0]?.[0]; if(input){ for(let i=0;i<input.length;i++){this.buffer[this.offset++]=input[i];if(this.offset===1024){this.port.postMessage(this.buffer.slice());this.offset=0;}} } for(const output of outputs)for(const channel of output)channel.fill(0); return true; } } registerProcessor('covlo-capture',CovloCapture);`,
          ],
          { type: "text/javascript" },
        ),
      );
      await context.audioWorklet.addModule(url);
      if (token !== epoch.current) {
        stream.getTracks().forEach((t) => t.stop());
        await context.close();
        URL.revokeObjectURL(url);
        return;
      }
      const node = new AudioWorkletNode(context, "covlo-capture");
      const source = context.createMediaStreamSource(stream);
      source.connect(node);
      node.connect(context.destination);
      const s = {
        generation: 0,
        stream,
        context,
        node,
        url,
        threadId: prepared.threadId,
        language: props.language,
        processing: false,
      };
      session.current = s;
      const detector = new VoiceTurnDetector(
        context.sampleRate,
        () => {
          const current = session.current;
          if (current !== s) return;
          current.generation++;
          current.audio?.pause();
          setStatus("Listening…");
        },
        (samples) => {
          void process(samples);
        },
      );
      node.port.onmessage = (event: MessageEvent<Float32Array>) => {
        if (session.current === s) detector.push(event.data);
      };
      props.onThread(prepared.threadId);
      setStatus("Listening…");
    } catch (error) {
      stream?.getTracks().forEach((t) => t.stop());
      if (context) await context.close().catch(() => {});
      if (url) URL.revokeObjectURL(url);
      setStatus("");
      toast.error(error instanceof Error ? error.message : "Microphone unavailable.");
    } finally {
      starting.current = false;
    }
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        disabled={props.disabled && !session.current}
        onClick={() => (session.current || starting.current ? stop() : void start())}
        aria-pressed={!!status}
        className={`inline-flex items-center gap-2 rounded-full px-3 py-2 text-sm font-semibold ${status ? "bg-rose-50 text-rose-700" : "bg-indigo-50 text-indigo-700"} disabled:opacity-40`}
      >
        {status ? <MicOff className="size-4" /> : <AudioLines className="size-4" />}
        {status ? "End voice" : "Talk to Covlo"}
      </button>
      {status && (
        <span role="status" className="text-xs text-slate-500">
          {status}
        </span>
      )}
    </div>
  );
}
