import type { CovloEvent } from "./covlo-intelligence";

export async function readCovloStream(
  stream: ReadableStream<Uint8Array>,
  onEvent: (event: CovloEvent) => void,
) {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let pending = "";
  let complete = false;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      pending += decoder.decode(value, { stream: true });
      const lines = pending.split("\n");
      pending = lines.pop() || "";
      for (const line of lines)
        if (line.trim()) {
          const event = JSON.parse(line) as CovloEvent;
          if (event.type === "error") throw new Error(event.message);
          if (event.type === "done") complete = true;
          onEvent(event);
        }
    }
    if (!complete)
      throw new Error("Connection interrupted. Check conversation history before retrying.");
  } finally {
    await reader.cancel().catch(() => {});
  }
}

export type CovloAttachment = { name: string; text?: string; image?: string };
export async function readCovloAttachment(file: File): Promise<CovloAttachment> {
  if (["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
    if (file.size > 2 * 1024 * 1024) throw new Error("Use an image smaller than 2 MB.");
    const image = await new Promise<string>((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result));
      r.onerror = () => reject(new Error("Could not read the image."));
      r.readAsDataURL(file);
    });
    return { name: file.name.slice(0, 120), image };
  }
  if (!/\.(txt|csv)$/i.test(file.name) || file.size > 24000)
    throw new Error("Attach a PNG, JPEG, WebP, or a small TXT/CSV file (up to 8,000 characters).");
  const text = await file.text();
  if (!text.trim() || text.length > 8000)
    throw new Error("Text attachment must contain 1–8,000 characters.");
  return { name: file.name.slice(0, 120), text };
}
