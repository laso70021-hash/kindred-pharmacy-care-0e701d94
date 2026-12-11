import { expect, it } from "vitest";
import { bulkImportStatementTimeout } from "@/lib/bulk-import-runtime";

it("bounds the inventory deletion budget without extending unrelated operations", () => {
  for (const length of [1, 3317, 5000])
    expect(
      bulkImportStatementTimeout({
        kind: "rpc",
        name: "delete_inventory_products",
        args: { _ids: Array(length).fill("id") },
      }),
    ).toBe(300_000);
  for (const ids of [undefined, {}, [], Array(5001).fill("id")])
    expect(
      bulkImportStatementTimeout({
        kind: "rpc",
        name: "delete_inventory_products",
        args: { _ids: ids },
      }),
    ).toBeNull();
  expect(
    bulkImportStatementTimeout({
      kind: "table",
      name: "delete_inventory_products",
      args: { _ids: ["id"] },
    }),
  ).toBeNull();
  expect(
    bulkImportStatementTimeout({ kind: "rpc", name: "create_sale", args: { _ids: ["id"] } }),
  ).toBeNull();
});

it("gives bounded imports time to finish without changing other query budgets", () => {
  const args = { _rows: Array.from({ length: 3317 }, () => ({})) };
  expect(bulkImportStatementTimeout({ kind: "rpc", name: "enterprise_import_preview", args })).toBe(
    120_000,
  );
  expect(bulkImportStatementTimeout({ kind: "rpc", name: "enterprise_commit_import", args })).toBe(
    300_000,
  );
  expect(bulkImportStatementTimeout({ kind: "rpc", name: "import_business_rows", args })).toBe(
    300_000,
  );
  expect(bulkImportStatementTimeout({ kind: "rpc", name: "create_sale", args })).toBeNull();
  expect(
    bulkImportStatementTimeout({ kind: "table", name: "enterprise_commit_import", args }),
  ).toBeNull();
  for (const rows of [undefined, {}, [], Array.from({ length: 5001 }, () => ({}))])
    expect(
      bulkImportStatementTimeout({
        kind: "rpc",
        name: "enterprise_commit_import",
        args: { _rows: rows },
      }),
    ).toBeNull();
});
