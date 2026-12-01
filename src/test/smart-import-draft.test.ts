import { describe, expect, it } from "vitest";
import { readSmartDraft, writeSmartDraft, smartDraftKey } from "@/lib/smart-import-draft";
describe("Browser session draft recovery", () => {
  it("restores values under an account, business and branch key without inventory/database writes", () => {
    const data = new Map<string, string>();
    const storage = {
      setItem: (key: string, value: string) => {
        data.set(key, value);
      },
      getItem: (key: string) => data.get(key) ?? null,
    };
    const key = smartDraftKey("user", "business", "branch");
    writeSmartDraft(storage, key, {
      rows: [{ name: "User draft", selling_price: "25", expiry_date: "2027/1/12" }],
      changes: [],
      sources: ["uploaded.pdf"],
      excluded: [],
      mode: "receive",
      task: "",
      operations: [],
      updatedAt: new Date().toISOString(),
    });
    expect(readSmartDraft(storage, key)?.rows[0]).toMatchObject({
      selling_price: "25",
      expiry_date: "2027/1/12",
    });
    expect(readSmartDraft(storage, smartDraftKey("other-user", "business", "branch"))).toBeNull();
    expect(readSmartDraft(storage, smartDraftKey("user", "other-business", "branch"))).toBeNull();
    expect(readSmartDraft(storage, smartDraftKey("user", "business", "other-branch"))).toBeNull();
  });
  it("ignores malformed or unavailable recovery storage", () => {
    expect(readSmartDraft({ getItem: () => '{"rows":"invalid"}' }, "key")).toBeNull();
    expect(
      readSmartDraft(
        {
          getItem: () => {
            throw new Error("Blocked");
          },
        },
        "key",
      ),
    ).toBeNull();
  });
});
