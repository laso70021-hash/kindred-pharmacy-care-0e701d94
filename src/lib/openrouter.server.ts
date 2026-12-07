/** All platform AI goes through OpenRouter with one model. Server-only. */
export const AI_MODEL = process.env["OPENROUTER_MODEL"]?.trim() || "openai/gpt-5.6-terra";

export class GatewayError extends Error {
  code: string;
  httpStatus: number | undefined;
  ids: Record<string, string>;
  constructor(
    message: string,
    code: string,
    httpStatus?: number,
    ids: Record<string, string> = {},
  ) {
    super(message);
    this.code = code;
    this.httpStatus = httpStatus;
    this.ids = ids;
  }
}

type Part =
  | { type: "input_text"; text: string }
  | { type: "input_image"; image_url: string; detail?: "low" | "high" | "auto" };
type Msg = { role: "user" | "assistant" | "system"; content: string | Part[] };
type Format =
  | { type: "json_object" }
  | { type: "json_schema"; name: string; strict?: boolean; schema: unknown };
export type ResponseRequest = {
  model?: string;
  instructions?: string;
  input: string | Msg[];
  text?: { format: Format };
  maxOutputTokens?: number;
  temperature?: 0;
};
type OutputContent = { type: "output_text"; text: string } | { type: "refusal"; refusal: string };
export type ResponseResult = {
  output: { type: "message"; content: OutputContent[] }[];
  usage?: { promptTokens: number; completionTokens: number };
};

const toContent = (c: string | Part[]) =>
  typeof c === "string"
    ? c
    : c.map((p) =>
        p.type === "input_text"
          ? { type: "text", text: p.text }
          : { type: "image_url", image_url: { url: p.image_url, detail: p.detail ?? "auto" } },
      );

/** Same shape as a Responses call, sent to OpenRouter chat completions. Model is fixed to AI_MODEL. */
export async function generateResponse(req: ResponseRequest): Promise<ResponseResult> {
  const key = process.env["OPENROUTER_API"] || process.env["OPENROUTER_API_KEY"];
  if (!key) throw new GatewayError("OpenRouter key is not configured.", "missing_key", 500);
  const messages = [
    ...(req.instructions ? [{ role: "system", content: req.instructions }] : []),
    ...(typeof req.input === "string"
      ? [{ role: "user", content: req.input }]
      : req.input.map((m) => ({ role: m.role, content: toContent(m.content) }))),
  ];
  const f = req.text?.format;
  const response_format = !f
    ? undefined
    : f.type === "json_object"
      ? { type: "json_object" }
      : {
          type: "json_schema",
          json_schema: { name: f.name, strict: f.strict ?? true, schema: f.schema },
        };
  const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      "HTTP-Referer": "https://www.afyadawa.co.tz",
      "X-Title": "Afyadawa",
    },
    signal: AbortSignal.timeout(90000),
    body: JSON.stringify({
      model: AI_MODEL,
      ...(req.temperature === 0 ? {temperature:0} : {}),
      messages,
      max_tokens: Math.min(12000, Math.max(1, Math.floor(req.maxOutputTokens ?? 4096))),
      ...(response_format ? { response_format } : {}),
    }),
  });
  const body = (await res.json().catch(() => null)) as {
    id?: string;
    usage?: { prompt_tokens?: number; completion_tokens?: number };
    error?: { message?: string; code?: string | number };
    choices?: { message?: { content?: string | null; refusal?: string | null } }[];
  } | null;
  if (!res.ok || body?.error) {
    const status = res.ok ? Number(body?.error?.code) || 500 : res.status;
    throw new GatewayError(
      body?.error?.message || `OpenRouter request failed (${status})`,
      String(body?.error?.code ?? status),
      status,
      body?.id ? { id: body.id } : {},
    );
  }
  const msg = body?.choices?.[0]?.message;
  const content: OutputContent[] = msg?.refusal
    ? [{ type: "refusal", refusal: msg.refusal }]
    : [
        {
          type: "output_text",
          text: (msg?.content ?? "").replace(/^```(?:json)?\s*|\s*```$/g, ""),
        },
      ];
  const u = body?.usage;
  const usage =
    u &&
    Number.isInteger(u.prompt_tokens) &&
    Number.isInteger(u.completion_tokens) &&
    u.prompt_tokens! >= 0 &&
    u.completion_tokens! >= 0
      ? { promptTokens: u.prompt_tokens!, completionTokens: u.completion_tokens! }
      : undefined;
  return { output: [{ type: "message", content }], ...(usage ? { usage } : {}) };
}

/** Joins the text of a result. */
export const responseText = (r: ResponseResult) =>
  r.output
    .flatMap((o) => o.content)
    .filter((c): c is { type: "output_text"; text: string } => c.type === "output_text")
    .map((c) => c.text)
    .join("")
    .trim();
