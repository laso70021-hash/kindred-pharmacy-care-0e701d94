import { z } from "zod";
import { fetchWithTimeout } from "@/lib/fetch-with-timeout";

/** v8 UUIDs cannot have been submitted by retired direct-to-Supabase clients. */
export function continuityOperationId() {
  const id = crypto.randomUUID();
  return `${id.slice(0, 14)}8${id.slice(15)}`;
}
export const isContinuityOperation = (id: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id);
export const newOperationBackend = (
  id: string,
  sourceAvailable: boolean,
): "supabase" | "cloudhike" =>
  sourceAvailable || !isContinuityOperation(id) ? "supabase" : "cloudhike";

export const continuitySaleInput = z
  .object({
    actorId: z.string().uuid(),
    id: z.string().uuid(),
    pharmacyId: z.string().uuid(),
    branchId: z.string().uuid(),
    capturedAt: z.string().datetime({ offset: true }),
    payload: z
      .object({
        items: z
          .array(
            z
              .object({
                product_id: z.string().uuid(),
                quantity: z.number().int().positive().max(1_000_000),
                unit_price: z.number().finite().nonnegative(),
                name: z.string().max(500).optional(),
              })
              .strict(),
          )
          .min(1)
          .max(200),
        method: z.enum(["cash", "mpesa", "tigopesa", "airtel", "card", "bank"]),
        discount: z.number().finite().nonnegative().optional(),
        reference: z.string().max(500).optional(),
        delivery: z
          .object({ address: z.string(), name: z.string(), phone: z.string(), note: z.string() })
          .optional(),
      })
      .strict(),
  })
  .strict();
export type ContinuitySaleInput = z.infer<typeof continuitySaleInput>;

export interface ContinuityCatalogue {
  backend: "supabase" | "cloudhike";
  isAdministrator?: boolean;
  user: { id: string; email: string };
  branches: {
    id: string;
    pharmacyId: string;
    business: string;
    name: string;
    canDiscount: boolean;
  }[];
  products: { id: string; name: string; price: number; quantity: number }[];
  pendingRecovery: number;
}

export async function continuityRequest<T>(
  action: string,
  input: object = {},
  token?: string,
): Promise<T> {
  const response = await fetchWithTimeout(
    "/api/continuity",
    {
      method: "POST",
      credentials: "same-origin",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ action, ...input }),
    },
    action === "login" ? 90_000 : 25_000,
  ).catch((error: unknown) => {
    if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError"))
      throw new Error(
        action === "login"
          ? "The sign-in service is taking longer than expected. Please try again shortly."
          : "The connection timed out. Please try again.",
      );
    throw error;
  });
  const data = await response.json();
  if (!response.ok)
    throw Object.assign(new Error(data.error || "Continuity service unavailable"), {
      code: data.code || "",
      status: response.status,
    });
  return data as T;
}
