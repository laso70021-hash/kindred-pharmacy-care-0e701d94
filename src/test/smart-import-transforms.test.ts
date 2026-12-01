import { describe, expect, it } from "vitest";
import { transformSmartRows } from "@/lib/smart-import-transforms";
describe("Power Query style fill transformations", () => {
  it("fills down blank cells from the nearest preceding nonempty cell, preserving zero, false and originals", () => {
    const rows = [
      { description: "" },
      { description: "First" },
      { description: "  " },
      { description: "0" },
      { description: "" },
      { description: "false" },
      { description: "" },
    ];
    const result = transformSmartRows(rows, {
      kind: "fill_down",
      column: "description",
      sourceColumn: null,
    });
    expect(result.rows.map((row) => row["description"])).toEqual([
      "",
      "First",
      "First",
      "0",
      "0",
      "false",
      "false",
    ]);
    expect(rows[2]?.description).toBe("  ");
    expect(result.changes).toHaveLength(3);
    expect(result.changes[0]?.source).toContain("row 2");
  });
  it("fills up from the nearest following nonempty cell without crossing files or excluded rows", () => {
    const rows = [
      { description: "" },
      { description: "First" },
      { description: "" },
      { description: "Other file" },
      { description: "" },
    ];
    const result = transformSmartRows(
      rows,
      { kind: "fill_up", column: "description", sourceColumn: null },
      { sources: ["a", "a", "a", "b", "b"] },
    );
    expect(result.rows.map((row) => row["description"])).toEqual([
      "First",
      "First",
      "",
      "Other file",
      "",
    ]);
    const excluded = transformSmartRows(
      [{ description: "A" }, { description: "" }, { description: "" }],
      { kind: "fill_down", column: "description", sourceColumn: null },
      { excluded: new Set([1]) },
    );
    expect(excluded.changes).toEqual([]);
  });
  it("allows explicit manual price/date fill but forbids automatic protected or fabricated identifiers", () => {
    for (const column of [
      "cost_price",
      "selling_price",
      "expiry_date",
      "quantity",
      "batch_number",
      "strength",
      "barcode",
      "sku",
      "is_prescription_required",
      "name",
    ]) {
      const operation = { kind: "fill_down" as const, column, sourceColumn: null };
      expect(() =>
        transformSmartRows([{ [column]: "VERIFIED" }, {}], operation, { automated: true }),
      ).toThrow("Automatic rules");
      expect(transformSmartRows([{ [column]: "VERIFIED" }, {}], operation).rows[1]?.[column]).toBe(
        "VERIFIED",
      );
    }
  });
  it("copy rules use this row’s actual source value and never replace nonempty data", () => {
    const result = transformSmartRows(
      [
        { name: "Source wording", generic_name: "" },
        { name: "Second item", generic_name: "Verified elsewhere" },
      ],
      { kind: "copy", column: "generic_name", sourceColumn: "name" },
      { automated: true },
    );
    expect(result.rows[0]?.["generic_name"]).toBe("Source wording");
    expect(result.rows[1]?.["generic_name"]).toBe("Verified elsewhere");
    expect(() =>
      transformSmartRows([], { kind: "copy", column: "arbitrary", sourceColumn: "name" }),
    ).toThrow();
  });
});
