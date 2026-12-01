import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { AI_MODEL } from "./openrouter.server";

/** Conservative reservation for two provider calls, bounded tool output and a low-detail image. */
export function covloTokenReservation(facts: unknown, history: string[], message: string): number {
  const bytes = (value: string) => new TextEncoder().encode(value).length;
  return bytes(JSON.stringify(facts)) * 5 + bytes(history.join("\n") + message) * 2 + 80000;
}

export async function admitCovloRequest(
  actor: string,
  pharmacy: string,
  branch: string | null,
  thread: string | null,
  estimatedTokens: number,
  model = AI_MODEL,
  feature: "covlo" | "import_ai" | "prescription" = "covlo",
) {
  if (!process.env["OPENROUTER_API"] && !process.env["OPENROUTER_API_KEY"])
    throw new Error("AI is not configured. Ask the platform owner to configure OpenRouter.");
  const { data, error } = await supabaseAdmin.rpc("admit_covlo_request", {
    _actor_user_id: actor,
    _pharmacy_id: pharmacy,
    ...(branch ? { _branch_id: branch } : {}),
    ...(thread ? { _thread_id: thread } : {}),
    _model: model,
    _estimated_tokens: estimatedTokens,
    _feature_slug: feature,
  });
  if (error) throw new Error("Could not authorize AI usage. Reconnect and try again.");
  const admission = data?.[0];
  if (!admission?.admitted || !admission.audit_id)
    throw new Error(
      admission?.reason === "monthly_quota_exceeded"
        ? "The remaining monthly AI allowance cannot cover this request. Ask the business owner to review the plan limit."
        : "AI usage is not currently authorized.",
    );
  return admission.audit_id;
}

export async function finalizeCovloRequest(
  id: string,
  usage: { promptTokens: number; completionTokens: number },
  tools: string[],
  model = AI_MODEL,
) {
  const { error } = await supabaseAdmin.rpc("finalize_covlo_request", {
    _audit_id: id,
    _status: "completed",
    _model: model,
    _prompt_tokens: usage.promptTokens,
    _completion_tokens: usage.completionTokens,
    _total_tokens: usage.promptTokens + usage.completionTokens,
    _tool_names: [...new Set(tools)],
  });
  if (error)
    throw new Error(
      "AI usage confirmation failed. The reservation remains for administrator review.",
    );
}

/** Keep uncertain outcomes reserved: a lost provider response must not create free quota. */
export async function recordUncertainCovloRequest(id: string, tools: string[]) {
  const { error } = await supabaseAdmin
    .from("covlo_usage_audits")
    .update({ tool_names: [...new Set(tools)] })
    .eq("id", id)
    .eq("status", "admitted");
  if (error) console.error("covlo_audit_pending", { auditId: id });
}
