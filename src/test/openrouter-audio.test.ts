import { afterEach, describe, expect, it, vi } from "vitest";
import {
  COVLO_STT_MODEL,
  COVLO_TTS_MODEL,
  speakCovloAudio,
  transcribeCovloAudio,
  validateVoiceWav,
} from "@/lib/openrouter-audio.server";

function wav(seconds = 0.2) {
  const b = Buffer.alloc(44 + seconds * 32000);
  b.write("RIFF");
  b.writeUInt32LE(b.length - 8, 4);
  b.write("WAVE", 8);
  b.write("fmt ", 12);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(16000, 24);
  b.writeUInt32LE(32000, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write("data", 36);
  b.writeUInt32LE(b.length - 44, 40);
  return b;
}
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
describe("OpenRouter voice adapter", () => {
  it("validates actual audio headers and duration instead of trusting browser metadata", () => {
    expect(validateVoiceWav(wav().toString("base64")).seconds).toBe(0.2);
    const bad = wav();
    bad.writeUInt32LE(8000, 24);
    expect(() => validateVoiceWav(bad.toString("base64"))).toThrow("16 kHz");
    expect(() => validateVoiceWav(wav(31).toString("base64"))).toThrow();
    expect(() => validateVoiceWav("not base64")).toThrow();
  });
  it("uses the existing OpenRouter credential and dedicated STT endpoint", async () => {
    vi.stubEnv("OPENROUTER_API", "server-test-key");
    const request = vi.fn(
      async () =>
        new Response(JSON.stringify({ text: "Habari." }), {
          headers: { "Content-Type": "application/json" },
        }),
    );
    vi.stubGlobal("fetch", request);
    expect(await transcribeCovloAudio(wav().toString("base64"), "sw")).toBe("Habari.");
    const [url, init] = request.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://openrouter.ai/api/v1/audio/transcriptions");
    expect(init.headers).toHaveProperty("Authorization", "Bearer server-test-key");
    expect(JSON.parse(init.body as string)).toMatchObject({
      model: COVLO_STT_MODEL,
      language: "sw",
      input_audio: { format: "wav" },
    });
  });
  it("uses a catalogued speech model rather than sending audio to the reasoning model", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "server-test-key");
    const request = vi.fn(
      async () =>
        new Response(new Uint8Array([73, 68, 51]), { headers: { "Content-Type": "audio/mpeg" } }),
    );
    vi.stubGlobal("fetch", request);
    expect(await speakCovloAudio("Habari.", "sw")).toBe("SUQz");
    const [url, init] = request.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://openrouter.ai/api/v1/audio/speech");
    expect(JSON.parse(init.body as string)).toMatchObject({
      model: COVLO_TTS_MODEL,
      input: "Habari.",
      voice: "sarah",
      response_format: "mp3",
    });
  });
  it("does not expose provider error bodies containing private transcript data", async () => {
    vi.stubEnv("OPENROUTER_API", "server-test-key");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("private transcript and credentials", { status: 403 })),
    );
    await expect(speakCovloAudio("hello", "en")).rejects.toThrow(
      "OpenRouter speech is unavailable",
    );
  });
  it("refuses missing server credentials and oversized responses", async () => {
    vi.stubEnv("OPENROUTER_API", "");
    vi.stubEnv("OPENROUTER_API_KEY", "");
    await expect(speakCovloAudio("hello", "en")).rejects.toThrow("not configured");
    vi.stubEnv("OPENROUTER_API", "key");
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(new Uint8Array(5 * 1024 * 1024 + 1), {
            headers: { "Content-Type": "audio/mpeg" },
          }),
      ),
    );
    await expect(speakCovloAudio("hello", "en")).rejects.toThrow("audio limit");
  });
});
