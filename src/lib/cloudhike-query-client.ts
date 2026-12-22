import type { CloudQuery } from "./cloudhike-query.server";
export function createCloudhikeDataClient(send: (input: CloudQuery) => Promise<any>) {
  const pending = new Map<string, string>();
  async function rpc(name: string, args: Record<string, unknown> = {}, offline?: CloudQuery["offline"]) {
    const mutates =
      /^(save_|create_|import_|submit_|sync_|receive_|confirm_|review_|advance_|report_|resolve_|update_|delete_|record_|start_|close_|end_|extend_|set_|assign_|accept_)/.test(
        name,
      );
    let key = "";
    let requestId: string = crypto.randomUUID();
    if (mutates) {
      const bytes = await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(JSON.stringify({ name, args, offline })),
      );
      key =
        "afyadawa:native-operation:" +
        Array.from(new Uint8Array(bytes), (n) => n.toString(16).padStart(2, "0")).join("");
      try {
        requestId = sessionStorage.getItem(key) ?? pending.get(key) ?? requestId;
        sessionStorage.setItem(key, requestId);
      } catch {
        requestId = pending.get(key) ?? requestId;
      }
      pending.set(key, requestId);
    }
    const result = await send({ kind: "rpc", name, args, requestId, ...(offline ? { offline } : {}) });
    if (mutates && !result.error) {
      if (pending.get(key) === requestId) pending.delete(key);
      try {
        if (sessionStorage.getItem(key) === requestId) sessionStorage.removeItem(key);
      } catch {}
    }
    return result;
  }
  class Builder implements PromiseLike<any> {
    input: CloudQuery;
    constructor(table: string) {
      this.input = {
        kind: "table",
        table,
        operation: "SELECT",
        requestId: crypto.randomUUID(),
        filters: [],
        orders: [],
      };
    }
    select(value = "*", options: { count?: string; head?: boolean } = {}) {
      this.input.select = value;
      this.input.count = options.count === "exact";
      this.input.head = options.head === true;
      return this;
    }
    eq(column: string, value: unknown) {
      this.input.filters!.push({ column, op: "eq", value });
      return this;
    }
    neq(column: string, value: unknown) {
      this.input.filters!.push({ column, op: "neq", value });
      return this;
    }
    gt(column: string, value: unknown) {
      this.input.filters!.push({ column, op: "gt", value });
      return this;
    }
    gte(column: string, value: unknown) {
      this.input.filters!.push({ column, op: "gte", value });
      return this;
    }
    lt(column: string, value: unknown) {
      this.input.filters!.push({ column, op: "lt", value });
      return this;
    }
    lte(column: string, value: unknown) {
      this.input.filters!.push({ column, op: "lte", value });
      return this;
    }
    ilike(column: string, value: unknown) {
      this.input.filters!.push({ column, op: "ilike", value });
      return this;
    }
    not(column: string, op: string, value: unknown) {
      this.input.filters!.push({ column, op: "not." + op, value });
      return this;
    }
    or(value: string) {
      this.input.or = value.split(",").map((part) => {
        const [column, op, ...rest] = part.split(".");
        return {
          column: column!,
          op: op!,
          value: op === "is" && rest.join(".") === "null" ? null : rest.join("."),
        };
      });
      return this;
    }
    insert(values: Record<string, unknown> | Record<string, unknown>[]) {
      this.input.operation = "INSERT";
      this.input.values = values;
      return this;
    }
    update(values: Record<string, unknown>) {
      this.input.operation = "UPDATE";
      this.input.values = values;
      return this;
    }
    upsert(values: Record<string, unknown> | Record<string, unknown>[], options: {onConflict?:string;ignoreDuplicates?:boolean} = {}) {
      this.input.operation="INSERT";this.input.values=values;
      this.input.onConflict=options.onConflict?.split(',').map(s=>s.trim())??[];
      this.input.ignoreDuplicates=options.ignoreDuplicates===true;
      return this;
    }
    delete() {
      this.input.operation = "DELETE";
      return this;
    }
    in(column: string, value: unknown[]) {
      this.input.filters!.push({ column, op: "in", value });
      return this;
    }
    is(column: string, value: unknown) {
      this.input.filters!.push({ column, op: "is", value });
      return this;
    }
    order(column: string, options: { ascending?: boolean } = {}) {
      this.input.orders!.push({ column, ascending: options.ascending !== false });
      return this;
    }
    range(from: number, to: number) {
      this.input.from = from;
      this.input.to = to;
      return this;
    }
    limit(n: number) {
      return this.range(0, n - 1);
    }
    single() {
      this.input.single = true;
      return this;
    }
    maybeSingle() {
      this.input.maybe = true;
      return this;
    }
    then<TResult1 = any, TResult2 = never>(
      yes?: ((value: any) => TResult1 | PromiseLike<TResult1>) | null,
      no?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
    ) {
      return send(this.input).then(yes, no);
    }
  }
  return {
    from: (table: string) => new Builder(table),
    rpc,
  };
}
