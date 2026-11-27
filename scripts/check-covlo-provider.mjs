// Run with: node --env-file=.env scripts/check-covlo-provider.mjs
// Uses a synthetic prompt only; no business or patient records are transmitted.
const key = process.env.OPENROUTER_API || process.env.OPENROUTER_API_KEY;
if (!key) throw new Error("OpenRouter key is not configured.");
const model = "openai/gpt-5.6-terra";
const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
  method: "POST",
  signal: AbortSignal.timeout(45000),
  headers: {
    Authorization: `Bearer ${key}`,
    "Content-Type": "application/json",
    "X-Title": "Afyadawa connection check",
  },
  body: JSON.stringify({
    model,
    messages: [{ role: "user", content: "Reply with exactly: Covlo connection OK" }],
    max_tokens: 32,
    reasoning: { effort: "none" },
  }),
});
const result = await response.json();
if (!response.ok || result.error)
  throw new Error(
    `OpenRouter check failed: HTTP ${response.status}, code ${String(result.error?.code || "unknown")}`,
  );
if (!result.choices?.[0]?.message?.content?.includes("Covlo connection OK"))
  throw new Error("Provider did not return the expected check response.");
console.log(JSON.stringify({ ok: true, model, providerModel: result.model, usage: result.usage }));
