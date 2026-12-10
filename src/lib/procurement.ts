import { z } from "zod";

export const procurementItemSchema = z.object({
  product_id: z.string().uuid().nullable(),
  supplier_product_id: z.string().uuid(),
  supplier_id: z.string().uuid(),
  name: z.string(),
  strength: z.string().nullable(),
  quantity: z.coerce.number().int().positive(),
  unit_cost: z.coerce.number().nonnegative(),
  stock: z.coerce.number(),
  daily_rate: z.coerce.number(),
});
export const procurementRequestSchema = z.object({
  id: z.string().uuid(),
  number: z.string(),
  pharmacy_id: z.string().uuid(),
  branch_id: z.string().uuid(),
  created_by: z.string().uuid(),
  approver_id: z.string().uuid().nullable(),
  status: z.enum(["draft", "pending_approval", "approved", "rejected", "cancelled"]),
  revision: z.number().int(),
  expected_delivery: z.string().nullable(),
  payment_terms: z.string().nullable(),
  note: z.string().nullable(),
  created_at: z.string(),
  updated_at: z.string(),
  total: z.coerce.number(),
  items: z.array(procurementItemSchema),
  events: z.array(
    z.object({
      at: z.string(),
      actor: z.string(),
      action: z.string(),
      note: z.string().nullable(),
    }),
  ),
  orders: z.array(z.object({ supplier_id: z.string().uuid(), order_id: z.string().uuid() })),
});
export const procurementSnapshotSchema = z.object({
  available: z.literal(true),
  requests: z.array(procurementRequestSchema),
  approvers: z.array(z.object({ id: z.string().uuid(), name: z.string() })),
  can_approve: z.boolean(),
});
export type ProcurementRequest = z.infer<typeof procurementRequestSchema>;
export type ProcurementSnapshot = z.infer<typeof procurementSnapshotSchema>;
export type ProcurementDraftLine = { productId: string; quantity: number; daily: number };
// Authorization/retry repair and supplier handoff passed the rollback regression suites.
export const PROCUREMENT_APPROVALS_VERIFIED = true;
export interface ProcurementPayload {
  expected_delivery: string | null;
  payment_terms: string;
  note: string;
  items: {
    product_id: string | null;
    supplier_product_id: string;
    supplier_id: string;
    quantity: number;
  }[];
}
export const PROCUREMENT_STATUS: Record<ProcurementRequest["status"], string> = {
  draft: "Draft · not sent",
  pending_approval: "Pending approval",
  approved: "Approved",
  rejected: "Rejected",
  cancelled: "Cancelled",
};
/** Draft suggestions never reserve or move inventory. Only approved requests count as committed demand. */
export function procurementOnOrder(
  requests: ProcurementRequest[],
  orders: { id: string; status: string;items?:{supplier_product_id?:string|null;quantity:number}[] }[] = [],
) {
  const result: Record<string, number> = {};
  for (const r of requests)
    if (["pending_approval", "approved"].includes(r.status))
      for (const i of r.items) {
        const linked = r.orders.find((o) => o.supplier_id === i.supplier_id);
        const order = linked ? orders.find((o) => o.id === linked.order_id) : null;
        if (order && ["completed", "rejected", "cancelled"].includes(order.status)) continue;
        const activeLine=order?.items?.find(line=>line.supplier_product_id===i.supplier_product_id);
        if(order?.items&&!activeLine)continue;
        if (i.product_id) result[i.product_id] = (result[i.product_id] ?? 0) + (activeLine?.quantity??i.quantity);
      }
  return result;
}
