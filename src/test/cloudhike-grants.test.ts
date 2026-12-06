import { expect, it } from "vitest";
import {
  assertAuthenticatedTableGrant,
  assertAuthenticatedRpcGrant,
  type SourceGrantMetadata,
} from "@/lib/cloudhike-grants.server";
const metadata: SourceGrantMetadata = {
  tables: [
    {
      schema: "public",
      name: "sales",
      privileges: [
        { grantee: "authenticated", privilege: "SELECT" },
        { grantee: "service_role", privilege: "INSERT" },
      ],
    },
    { schema: "auth", name: "users", privileges: [{ grantee: "public", privilege: "SELECT" }] },
  ],
  functions: [
    { schema: "public", signature: "review_order(uuid)", privileges: ["authenticated"] },
    { schema: "public", signature: "review_order(uuid,text)", privileges: ["service_role"] },
    { schema: "afyadawa_private", signature: "afyadawa_private.export()", privileges: ["public"] },
  ],
};
it("preserves readable sales without granting direct sale insertion", () => {
  expect(() => assertAuthenticatedTableGrant(metadata, "sales", "SELECT")).not.toThrow();
  expect(() => assertAuthenticatedTableGrant(metadata, "sales", "INSERT")).toThrow();
});
it("does not expose auth schemas, unknown tables or arbitrary SQL operations", () => {
  expect(() => assertAuthenticatedTableGrant(metadata, "users", "SELECT")).toThrow();
  expect(() => assertAuthenticatedTableGrant(metadata, "missing", "SELECT")).toThrow();
  expect(() => assertAuthenticatedTableGrant(metadata, "sales", "TRUNCATE" as "SELECT")).toThrow();
});
it("never promotes a service-only RPC overload based on an allowed sibling", () => {
  expect(() => assertAuthenticatedRpcGrant(metadata, "review_order(uuid)")).not.toThrow();
  expect(() => assertAuthenticatedRpcGrant(metadata, "review_order(uuid,text)")).toThrow();
});
it("denies private and unknown functions even with broad inherited SQL rights", () => {
  expect(() => assertAuthenticatedRpcGrant(metadata, "afyadawa_private.export()")).toThrow();
  expect(() => assertAuthenticatedRpcGrant(metadata, "set_config(text,text,boolean)")).toThrow();
});
