import { describe, expect, it } from "vitest";
import {
  mirrorColumnType,
  mirrorIdentifier,
  mirrorObjectKey,
  mirrorSchema,
} from "@/lib/cloudhike-mirror";

describe("CloudHike mirror boundaries", () => {
  it("keeps copied application tables outside both providers' live tables", () => {
    expect(mirrorSchema("public")).toBe("supabase_mirror");
    expect(mirrorSchema("storage")).toBe("supabase_mirror_storage");
    expect(() => mirrorSchema("auth")).toThrow();
    expect(() => mirrorSchema("afyadawa_private")).toThrow();
  });
  it("allows portable numeric precision, dates and arrays without accepting SQL", () => {
    for (const type of [
      "numeric(18,4)",
      "bigint",
      "uuid",
      "jsonb",
      "text[]",
      "timestamp with time zone",
      "character varying(255)",
    ])
      expect(mirrorColumnType(type)).toBe(type);
    for (const type of [
      "text); DROP TABLE sales;--",
      "public.user_role",
      "text DEFAULT current_user",
      "text, secret text",
    ])
      expect(() => mirrorColumnType(type)).toThrow();
  });
  it("never allows an API identifier to escape its own table name", () => {
    expect(mirrorIdentifier("sale_items")).toBe('"sale_items"');
    for (const name of ["sales;drop table products", 'products"', "public.sales", "../sales"])
      expect(() => mirrorIdentifier(name)).toThrow();
  });
  it("uses source object IDs and versions instead of user-supplied paths", () => {
    const file = {
      id: "e4d9a6e3-ce6d-41e4-8ec4-acdd95e33200",
      bucket: "documents",
      name: "../../private.pdf",
      updatedAt: "2026-12-03T08:00:00Z",
      size: "20",
      contentType: "application/pdf",
    };
    const key = mirrorObjectKey("jegvtxmdxdpedqfptwiv", file);
    expect(key).not.toContain(file.name);
    expect(mirrorObjectKey("jegvtxmdxdpedqfptwiv", file)).toBe(key);
    expect(
      mirrorObjectKey("jegvtxmdxdpedqfptwiv", { ...file, updatedAt: "2026-12-03T09:00:00Z" }),
    ).not.toBe(key);
  });
});
