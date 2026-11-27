import { AI_MODEL, GatewayError } from "./openrouter.server";
export type Tool = {
  type: "function";
  function: { name: string; description: string; parameters: Record<string, unknown> };
};
export type ChatMessage = {
  role: "system" | "user" | "assistant" | "tool";
  content: unknown;
  tool_call_id?: string;
  tool_calls?: ToolCall[];
};
type ToolCall = { id: string; type: "function"; function: { name: string; arguments: string } };

async function request(
  body: Record<string, unknown>,
  signal: AbortSignal,
  attempt = 0,
): Promise<Response> {
  const key = process.env["OPENROUTER_API"] || process.env["OPENROUTER_API_KEY"];
  if (!key)
    throw new GatewayError(
      "AI is not configured. Ask the platform owner to configure OpenRouter.",
      "missing_key",
      503,
    );
  const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    signal,
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      "HTTP-Referer": "https://www.afyadawa.co.tz",
      "X-Title": "Afyadawa Covlo",
    },
    body: JSON.stringify({ model: AI_MODEL, max_tokens: 4096, ...body }),
  });
  // Retry only explicit temporary rejections, never a lost/uncertain network response.
  if ([429, 503].includes(response.status) && attempt === 0) {
    await response.body?.cancel();
    await new Promise((resolve) => setTimeout(resolve, 1000));
    return request(body, signal, 1);
  }
  if (!response.ok) {
    await response.body?.cancel();
    throw new GatewayError(
      response.status === 402
        ? "AI credits are exhausted. Ask the platform owner to add credits."
        : response.status === 429
          ? "Covlo is busy. Please try again shortly."
          : `AI provider unavailable (${response.status}). Your message is saved.`,
      "provider_error",
      response.status,
    );
  }
  return response;
}

export async function runCovloTools({
  messages,
  tools,
  execute,
  onText,
  onTool,
  signal,
}: {
  messages: ChatMessage[];
  tools: Tool[];
  execute: (name: string, args: unknown) => Promise<unknown>;
  onText: (text: string) => void;
  onTool: (name: string) => void;
  signal: AbortSignal;
}) {
  const conversation = [...messages];
  const usage = { promptTokens: 0, completionTokens: 0, model: AI_MODEL };
  let usageReports = 0;
  const track = (u?: { prompt_tokens?: number; completion_tokens?: number }) => {
    if (
      typeof u?.prompt_tokens !== "number" ||
      typeof u?.completion_tokens !== "number" ||
      !Number.isFinite(u.prompt_tokens) ||
      !Number.isFinite(u.completion_tokens) ||
      u.prompt_tokens < 0 ||
      u.completion_tokens < 0
    )
      return;
    usageReports++;
    usage.promptTokens += u?.prompt_tokens || 0;
    usage.completionTokens += u?.completion_tokens || 0;
  };
  // One bounded planning pass. Tools only retrieve approved facts or perform arithmetic.
  const plan = await request(
    {
      messages: conversation,
      tools,
      tool_choice: "auto",
      parallel_tool_calls: false,
      max_tokens: 800,
    },
    signal,
  );
  const result = await plan.json();
  if (result.error || !result.choices?.[0]?.message)
    throw new Error("AI returned an invalid tool plan.");
  track(result.usage);
  const calls = (result.choices[0].message.tool_calls || []) as ToolCall[];
  if (calls.length > 3)
    throw new Error("AI requested too many tools. Try a more specific question.");
  if (calls.length) {
    conversation.push({ role: "assistant", content: null, tool_calls: calls });
    for (const call of calls) {
      if (!tools.some((t) => t.function.name === call.function.name))
        throw new Error("AI requested an unsupported tool.");
      onTool(call.function.name);
      let output: unknown;
      try {
        output = await execute(call.function.name, JSON.parse(call.function.arguments));
      } catch {
        output = {
          error:
            "Tool input was invalid or this information is unavailable. Do not infer missing results.",
        };
      }
      conversation.push({ role: "tool", tool_call_id: call.id, content: JSON.stringify(output) });
    }
  }
  // The final answer always streams; no model-controlled mutations or further tools.
  const response = await request(
    { messages: conversation, stream: true, stream_options: { include_usage: true } },
    signal,
  );
  if (!response.body) throw new Error("AI response stream is unavailable.");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let pending = "";
  let answer = "";
  let finished = false;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      pending += decoder.decode(value, { stream: true });
      const lines = pending.split("\n");
      pending = lines.pop() || "";
      for (const line of lines) {
        if (!line.startsWith("data:")) continue;
        const raw = line.slice(5).trim();
        if (!raw || raw === "[DONE]") continue;
        const chunk = JSON.parse(raw);
        if (chunk.error) throw new Error("AI response was interrupted. Please retry.");
        track(chunk.usage);
        if (chunk.choices?.[0]?.finish_reason === "stop") finished = true;
        if (chunk.choices?.[0]?.delta?.refusal)
          throw new Error("Covlo cannot assist with this request.");
        const delta = chunk.choices?.[0]?.delta?.content;
        if (typeof delta === "string") {
          answer += delta;
          if (answer.length > 24000) throw new Error("AI response exceeded its limit.");
          onText(delta);
        }
      }
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  if (!finished || !answer.trim())
    throw new Error("AI did not finish its response. The incomplete answer was not saved.");
  if (usageReports < 2)
    throw new Error(
      "AI usage could not be confirmed. The request remains reserved for administrator review.",
    );
  return { answer, usage };
}
