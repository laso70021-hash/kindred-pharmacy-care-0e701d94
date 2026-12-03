import type { SupabaseClient } from "@supabase/supabase-js";
export type DocumentAction =
  "view" | "upload" | "analyze" | "edit" | "import" | "export" | "delete";
/** Use the caller's JWT; authorization and its durable audit never use an admin client. */
export async function requireDocumentAction(
  sb: SupabaseClient,
  pharmacyId: string,
  branchId: string,
  action: DocumentAction,
  reviewId?: string,
) {
  const { data, error } = await sb.rpc("authorize_document_action", {
    _pharmacy: pharmacyId,
    _branch: branchId,
    _action: action,
    _review: reviewId ?? null,
  });
  if (error)
    throw new Error(
      `Could not verify documents.${action}. Reconnect and select an assigned business branch.`,
    );
  if (!data?.allowed)
    throw new Error(
      data?.reason ||
        `Missing permission: documents.${action}. Ask the business owner to review your branch access.`,
    );
  return data;
}
