export interface Declaration {
  cash: number;
  mobile: number;
  card: number;
  bank: number;
  notes: string;
  submitted_at: string;
}
export interface Reconciliation {
  shift_id: string;
  submitted_at: string;
  notes: string;
  rows: { method: string; recorded: number; declared: number; variance: number }[];
  variance: number;
  status: "pending" | "approved" | "flagged";
  revision: number;
  review_note: string | null;
  exceptions: string[];
  audit: { action: string; at: string; actor: string; details: unknown }[];
}
export const declarationAmount = (value: string) =>
  /^\d+(\.\d{1,2})?$/.test(value) && Number(value) <= 1_000_000_000_000 ? Number(value) : null;
