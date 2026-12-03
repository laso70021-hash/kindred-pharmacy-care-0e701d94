export interface MirrorTable {
  schema: "public" | "storage";
  name: string;
  columns: { name: string; type: string }[];
  rows: string;
  count: number;
  checksum: string;
  keys?: string[];
}
export interface MirrorFile {
  id: string;
  bucket: string;
  name: string;
  updatedAt: string;
  size: string | null;
  contentType: string | null;
}
export interface MirrorSnapshot {
  version: 1;
  capturedAt: string;
  tables: MirrorTable[];
  files: MirrorFile[];
  users: unknown[];
  definitions: unknown;
  schemaVersion?: string;
  outboxEventIds?: string[];
}
export interface MirrorChanges {
  version: 1;
  capturedAt: string;
  schemaVersion: string;
  events: { id: string; seq: string; table: string; old: string | null; new: string | null }[];
  tables: Pick<MirrorTable, "schema" | "name" | "columns" | "keys">[];
  storageTables: MirrorTable[];
  files: MirrorFile[];
  users: unknown[];
  requiresSnapshot: boolean;
  pendingEvents: number;
}
export function mirrorSchema(source: string) {
  if (source === "public") return "supabase_mirror";
  if (source === "storage") return "supabase_mirror_storage";
  throw new Error("Unrecognized source schema");
}
export function mirrorIdentifier(name: string) {
  if (!/^[a-z_][a-z0-9_]{0,62}$/.test(name)) throw new Error("Invalid mirror identifier");
  return `"${name}"`;
}
/** Only portable built-in types, never arbitrary SQL from an API response. */
export function mirrorColumnType(type: string) {
  if (
    !/^(?:text|uuid|boolean|smallint|integer|bigint|real|double precision|jsonb?|bytea|date|inet|cidr|macaddr|oid|money|tsvector|tsquery|character varying(?:\(\d+\))?|character(?:\(\d+\))?|numeric(?:\(\d+(?:,\d+)?\))?|timestamp(?:\(\d+\))? (?:with|without) time zone|time(?:\(\d+\))? (?:with|without) time zone|interval(?:\(\d+\))?)(?:\[\])?$/.test(
      type,
    )
  )
    throw new Error("Unsupported portable column type");
  return type;
}
export function mirrorObjectKey(project: string, file: MirrorFile) {
  if (!/^[a-z0-9]{20}$/.test(project) || !/^[0-9a-f-]{36}$/.test(file.id))
    throw new Error("Invalid mirror object identity");
  return `supabase-mirror/${project}/${file.id}/${encodeURIComponent(file.updatedAt)}`;
}
