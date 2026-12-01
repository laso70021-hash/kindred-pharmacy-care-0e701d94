/** Dedicated OpenRouter speech endpoints. Never imported by browser code. */
import { GatewayError } from "./openrouter.server";

export const COVLO_STT_MODEL = "openai/whisper-large-v3";
export const COVLO_TTS_MODEL = "elevenlabs/eleven-v3";
export const VOICE_MAX_SECONDS = 30;
export const VOICE_MAX_BYTES = 44 + 16000 * 2 * VOICE_MAX_SECONDS;

function headers() {
  const key = process.env["OPENROUTER_API"] || process.env["OPENROUTER_API_KEY"];
  if (!key) throw new GatewayError("OpenRouter speech is not configured.", "missing_key", 503);
  return {
    Authorization: `Bearer ${key}`,
    "Content-Type": "application/json",
    "HTTP-Referer": "https://www.afyadawa.co.tz",
    "X-Title": "Afyadawa Covlo Voice",
  };
}

/** Accept only our bounded PCM capture format; client duration/format claims are untrusted. */
export function validateVoiceWav(base64: string) {
  if (
    !base64 ||
    base64.length > Math.ceil(VOICE_MAX_BYTES / 3) * 4 ||
    !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(base64)
  )
    throw new Error("Invalid voice recording. Record up to 30 seconds per turn.");
  const wav = Buffer.from(base64, "base64");
  if (
    wav.length < 3244 ||
    wav.length > VOICE_MAX_BYTES ||
    wav.toString("ascii", 0, 4) !== "RIFF" ||
    wav.toString("ascii", 8, 12) !== "WAVE" ||
    wav.toString("ascii", 12, 16) !== "fmt " ||
    wav.readUInt32LE(16) !== 16 ||
    wav.readUInt16LE(20) !== 1 ||
    wav.readUInt16LE(22) !== 1 ||
    wav.readUInt32LE(24) !== 16000 ||
    wav.readUInt32LE(28) !== 32000 ||
    wav.readUInt16LE(32) !== 2 ||
    wav.readUInt16LE(34) !== 16 ||
    wav.toString("ascii", 36, 40) !== "data" ||
    wav.readUInt32LE(40) !== wav.length - 44 ||
    wav.readUInt32LE(4) !== wav.length - 8 ||
    (wav.length - 44) % 2
  )
    throw new Error("Voice recording must be mono 16 kHz PCM WAV.");
  return { seconds: (wav.length - 44) / 32000, bytes: wav.length };
}

async function checked(response: Response) {
  if (response.ok) return;
  // Provider bodies may contain transcriptions, prompts or identifiers: do not return/log them.
  await response.body?.cancel();
  throw new GatewayError(
    response.status === 402
      ? "OpenRouter speech credit is unavailable. Ask the platform owner to review billing."
      : "OpenRouter speech is unavailable. Please try again later.",
    "speech_provider_error",
    response.status,
  );
}

export async function transcribeCovloAudio(
  base64: string,
  language: "en" | "sw",
  signal?: AbortSignal,
) {
  validateVoiceWav(base64);
  const response = await fetch("https://openrouter.ai/api/v1/audio/transcriptions", {
    method: "POST",
    headers: headers(),
    signal: signal
      ? AbortSignal.any([signal, AbortSignal.timeout(45000)])
      : AbortSignal.timeout(45000),
    body: JSON.stringify({
      model: COVLO_STT_MODEL,
      input_audio: { data: base64, format: "wav" },
      language,
      response_format: "json",
      temperature: 0,
    }),
  });
  await checked(response);
  const value = (await response.json()) as { text?: unknown };
  if (typeof value.text !== "string" || value.text.length > 4000)
    throw new Error("The voice transcript is too long or unavailable. Try a shorter turn.");
  return value.text.trim();
}

export async function speakCovloAudio(text: string, _language: "en" | "sw", signal?: AbortSignal) {
  if (!text.trim() || text.length > 4000)
    throw new Error("The spoken reply must contain between 1 and 4000 characters.");
  const response = await fetch("https://openrouter.ai/api/v1/audio/speech", {
    method: "POST",
    headers: headers(),
    signal: signal
      ? AbortSignal.any([signal, AbortSignal.timeout(60000)])
      : AbortSignal.timeout(60000),
    body: JSON.stringify({
      model: COVLO_TTS_MODEL,
      input: text,
      voice: "sarah",
      response_format: "mp3",
    }),
  });
  await checked(response);
  if (!response.headers.get("content-type")?.startsWith("audio/")) {
    await response.body?.cancel();
    throw new Error("The speech provider returned no playable audio.");
  }
  const reader = response.body?.getReader();
  if (!reader) throw new Error("No speech audio was returned.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const next = await reader.read();
      if (next.done) break;
      size += next.value.length;
      if (size > 5 * 1024 * 1024) throw new Error("The speech reply exceeded the audio limit.");
      chunks.push(next.value);
    }
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
  if (!size) throw new Error("No speech audio was returned.");
  return Buffer.concat(chunks).toString("base64");
}
