import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireCloudHikeAuth } from "@/lib/cloudhike-auth-middleware";

const scopeInput = z
  .object({
    pharmacyId: z.string().uuid(),
    branchId: z.string().uuid().nullable(),
    threadId: z.string().uuid().nullable(),
  })
  .strict();
const turnInput = scopeInput
  .extend({
    threadId: z.string().uuid(),
    language: z.enum(["en", "sw"]),
    audio: z.string().min(1).max(1280060),
  })
  .strict();
const speechInput = scopeInput
  .extend({ threadId: z.string().uuid(), language: z.enum(["en", "sw"]) })
  .strict();

/** Only authenticated calls may create a private voice conversation. No browser provider key. */
export const prepareCovloVoice = createServerFn({ method: "POST" })
  .middleware([requireCloudHikeAuth])
  .inputValidator((v: unknown) => scopeInput.parse(v))
  .handler(async ({ data, context }) => {
    const { requireCovloScope } = await import("./covlo-scope.server");
    const { requirePlanFeature } = await import("./plan-access.server");
    const scope = await requireCovloScope(
      context.cloudhike,
      context.userId,
      data.pharmacyId,
      data.branchId,
    );
    await requirePlanFeature(context.cloudhike, data.pharmacyId, "covlo");
    if (data.threadId) {
      await verifyThread(
        context.cloudhike,
        context.userId,
        data.pharmacyId,
        data.branchId,
        data.threadId,
      );
      return { threadId: data.threadId, role: scope.role };
    }
    const { data: thread, error } = await context.cloudhike
      .from("covlo_threads")
      .insert({
        pharmacy_id: data.pharmacyId,
        branch_id: data.branchId,
        user_id: context.userId,
        title: "Voice conversation",
      })
      .select("id")
      .single();
    if (error || !thread) throw new Error("Could not start your private voice conversation.");
    return { threadId: thread.id, role: scope.role };
  });

async function verifyThread(
  sb: import("@/lib/cloudhike-client.types").CloudHikeClient,
  uid: string,
  pid: string,
  branch: string | null,
  thread: string,
) {
  const { data, error } = await sb
    .from("covlo_threads")
    .select("id,branch_id")
    .eq("id", thread)
    .eq("user_id", uid)
    .eq("pharmacy_id", pid)
    .maybeSingle();
  if (error || !data || data.branch_id !== branch)
    throw new Error("Start a new voice conversation for this business and branch.");
}

async function completeAudio(id: string, model: string, operation: string) {
  const { cloudhikeAdmin } = await import("@/lib/cloudhike-server-client.server");
  const { error } = await (
    cloudhikeAdmin.rpc as unknown as (
      name: string,
      args: Record<string, unknown>,
    ) => Promise<{ error: unknown }>
  )("finalize_covlo_audio_request", { _audit: id, _model: model, _operation: operation });
  if (error)
    throw new Error(
      "Speech usage could not be confirmed. The reservation remains for administrator review.",
    );
}

export const transcribeCovloVoice = createServerFn({ method: "POST" })
  .middleware([requireCloudHikeAuth])
  .inputValidator((v: unknown) => turnInput.parse(v))
  .handler(async ({ data, context }) => {
    const { requireCovloScope } = await import("./covlo-scope.server");
    const { requirePlanFeature } = await import("./plan-access.server");
    await requireCovloScope(context.cloudhike, context.userId, data.pharmacyId, data.branchId);
    await requirePlanFeature(context.cloudhike, data.pharmacyId, "covlo");
    await verifyThread(
      context.cloudhike,
      context.userId,
      data.pharmacyId,
      data.branchId,
      data.threadId,
    );
    const { validateVoiceWav, transcribeCovloAudio, COVLO_STT_MODEL } =
      await import("./openrouter-audio.server");
    const { seconds } = validateVoiceWav(data.audio);
    const { admitCovloRequest, recordUncertainCovloRequest } = await import("./covlo-audit.server");
    const audit = await admitCovloRequest(
      context.userId,
      data.pharmacyId,
      data.branchId,
      data.threadId,
      Math.ceil(seconds * 200) + 1000,
      COVLO_STT_MODEL,
    );
    try {
      const text = await transcribeCovloAudio(data.audio, data.language);
      await completeAudio(audit, COVLO_STT_MODEL, "speech_to_text");
      return { text };
    } catch (error) {
      await recordUncertainCovloRequest(audit, ["speech_to_text"]).catch(() => {});
      throw error;
    }
  });

/** Read speech only from this actor's saved assistant message, never a client-supplied reply. */
export const speakCovloVoice = createServerFn({ method: "POST" })
  .middleware([requireCloudHikeAuth])
  .inputValidator((v: unknown) => speechInput.parse(v))
  .handler(async ({ data, context }) => {
    const { requireCovloScope } = await import("./covlo-scope.server");
    const { requirePlanFeature } = await import("./plan-access.server");
    await requireCovloScope(context.cloudhike, context.userId, data.pharmacyId, data.branchId);
    await requirePlanFeature(context.cloudhike, data.pharmacyId, "covlo");
    await verifyThread(
      context.cloudhike,
      context.userId,
      data.pharmacyId,
      data.branchId,
      data.threadId,
    );
    const { data: message, error } = await context.cloudhike
      .from("covlo_messages")
      .select("id,content")
      .eq("thread_id", data.threadId)
      .eq("user_id", context.userId)
      .eq("pharmacy_id", data.pharmacyId)
      .eq("role", "assistant")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error || !message) throw new Error("No saved assistant reply is available to speak.");
    const text = message.content
      .split("\n\nSources / data coverage:")[0]!
      .replace(/[*#`]/g, "")
      .trim();
    if (text.length > 4000)
      throw new Error("This reply is too long to speak. Ask Covlo for a short summary.");
    const { speakCovloAudio, COVLO_TTS_MODEL } = await import("./openrouter-audio.server");
    const { admitCovloRequest, recordUncertainCovloRequest } = await import("./covlo-audit.server");
    const audit = await admitCovloRequest(
      context.userId,
      data.pharmacyId,
      data.branchId,
      data.threadId,
      text.length * 2 + 1000,
      COVLO_TTS_MODEL,
    );
    try {
      const audio = await speakCovloAudio(text, data.language);
      await completeAudio(audit, COVLO_TTS_MODEL, "text_to_speech");
      return { audio, mimeType: "audio/mpeg" as const, messageId: message.id };
    } catch (error) {
      await recordUncertainCovloRequest(audit, ["text_to_speech"]).catch(() => {});
      throw error;
    }
  });
