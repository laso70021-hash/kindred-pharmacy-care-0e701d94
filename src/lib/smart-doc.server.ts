import { smartDocRequest, smartDocResult } from "./smart-doc";

export async function extractMinexa(input: unknown) {
  const data = smartDocRequest.parse(input);
  const key = process.env["MINEXA_API_KEY"];
  if (!key) throw new Error("Smart Doc is not configured. Set MINEXA_API_KEY on the server.");
  const response = await fetch("https://api.minexa.ai/data/", {
    method: "POST",
    signal: AbortSignal.timeout(120000),
    redirect: "error",
    headers: { "Content-Type": "application/json", "api-key": key },
    body: JSON.stringify({
      batches: [{ scraper_id: data.scraperId, urls: data.urls }],
      threads: 1,
      ...(data.next ? { next: data.next } : {}),
    }),
  });
  if (!response.ok) {
    await response.body?.cancel();
    throw new Error(
      `Smart Doc extraction failed (${response.status}). Check your Minexa scraper, credits and API configuration.`,
    );
  }
  // Bound provider output before parsing. Never relay provider bodies or credentials on errors.
  const reader = response.body?.getReader();
  if (!reader) throw new Error("Smart Doc returned an empty response.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      size += part.value.byteLength;
      if (size > 4000000) throw new Error("Smart Doc response is too large. Extract fewer pages.");
      chunks.push(part.value);
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return smartDocResult(JSON.parse(new TextDecoder().decode(bytes)), data.urls);
  } catch {
    throw new Error(
      "Smart Doc could not read the extraction response. Check the scraper configuration.",
    );
  }
}
