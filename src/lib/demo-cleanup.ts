export interface DemoBusiness {
  id: string;
  name: string;
  business_type: "pharmacy" | "supplier";
  status: string;
  is_demo: boolean;
}
export interface DemoCleanupJob {
  id: string;
  targets: { id: string; name: string }[];
  created_at: string;
  pending_files: number;
}
export interface DemoRegistry {
  businesses: DemoBusiness[];
  jobs: DemoCleanupJob[];
}
export interface DemoPreview {
  targets: { id: string; name: string; business_type: string }[];
  counts: { table: string; count: number }[];
  total_rows: number;
  files: number;
  hash: string;
  blockers: { record_type: string; reason: string }[];
}
export interface DemoCleanupResult {
  job_id: string;
  deleted: boolean;
  pending_files: number;
  cleanup_error?: string;
}
export const demoDeleteConfirmation = "DELETE DEMOS";
