import type { SupabaseClient } from "@supabase/supabase-js";
import {
  SMART_MEMORY_TITLE,
  memoryRuleSchema,
  type SmartMemoryRule,
} from "./smart-import-transforms";

/** Caller-owned, tenant/branch-scoped memory in the existing RLS-protected AI history. */
export async function readSmartMemory(
  sb: SupabaseClient,
  userId: string,
  pharmacyId: string,
  branchId: string,
) {
  const { data: threads, error } = await sb
    .from("covlo_threads")
    .select("id")
    .eq("user_id", userId)
    .eq("pharmacy_id", pharmacyId)
    .eq("branch_id", branchId)
    .eq("title", SMART_MEMORY_TITLE)
    .order("created_at", { ascending: false })
    .limit(20);
  if (error) throw new Error("Could not load Smart Import memory.");
  if (!threads?.length) return [];
  const { data, error: messageError } = await sb
    .from("covlo_messages")
    .select("id,content,created_at")
    .eq("user_id", userId)
    .eq("pharmacy_id", pharmacyId)
    .eq("branch_id", branchId)
    .in(
      "thread_id",
      threads.map((thread) => thread.id),
    )
    .eq("role", "user")
    .order("created_at", { ascending: false })
    .limit(100);
  if (messageError) throw new Error("Could not read remembered rules.");
  return (data ?? []).flatMap((message) => {
    try {
      const parsed = memoryRuleSchema.safeParse(JSON.parse(message.content));
      return parsed.success && parsed.data.id === message.id ? [parsed.data] : [];
    } catch {
      return [];
    }
  });
}

export async function saveSmartMemory(
  sb: SupabaseClient,
  userId: string,
  pharmacyId: string,
  branchId: string,
  rule: SmartMemoryRule,
) {
  memoryRuleSchema.parse(rule);
  const { data: threads, error } = await sb
    .from("covlo_threads")
    .select("id")
    .eq("user_id", userId)
    .eq("pharmacy_id", pharmacyId)
    .eq("branch_id", branchId)
    .eq("title", SMART_MEMORY_TITLE)
    .order("created_at", { ascending: false })
    .limit(1);
  if (error) throw new Error("Could not access task memory.");
  let threadId = threads?.[0]?.id as string | undefined;
  if (!threadId) {
    const created = await sb
      .from("covlo_threads")
      .insert({
        user_id: userId,
        pharmacy_id: pharmacyId,
        branch_id: branchId,
        title: SMART_MEMORY_TITLE,
      })
      .select("id")
      .single();
    if (created.error || !created.data) throw new Error("Could not create task memory.");
    threadId = created.data.id;
  }
  const saved = await sb
    .from("covlo_messages")
    .insert({
      id: rule.id,
      user_id: userId,
      pharmacy_id: pharmacyId,
      branch_id: branchId,
      thread_id: threadId,
      role: "user",
      content: JSON.stringify(rule),
    });
  if (saved.error) throw new Error("Could not remember this task.");
}

export async function forgetSmartMemory(
  sb: SupabaseClient,
  userId: string,
  pharmacyId: string,
  branchId: string,
  id: string,
) {
  // Only validated memory entries can be removed; arbitrary conversation IDs are refused.
  const rules = await readSmartMemory(sb, userId, pharmacyId, branchId);
  if (!rules.some((rule) => rule.id === id))
    throw new Error("Remembered task not found in this scope.");
  const { error } = await sb
    .from("covlo_messages")
    .delete()
    .eq("id", id)
    .eq("user_id", userId)
    .eq("pharmacy_id", pharmacyId)
    .eq("branch_id", branchId);
  if (error) throw new Error("Could not forget this task.");
}
