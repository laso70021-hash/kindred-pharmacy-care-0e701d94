import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  repo: vi.fn(),
  read: vi.fn(),
  save: vi.fn(),
  forget: vi.fn(),
  generate: vi.fn(),
  admit: vi.fn(),
  finalize: vi.fn(),
  uncertain: vi.fn(),
}));
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => {
    let parse = (value: unknown) => value;
    const chain = {
      middleware: () => chain,
      inputValidator: (fn: (value: unknown) => unknown) => {
        parse = fn;
        return chain;
      },
      handler: (fn: (value: unknown) => unknown) => (arg: { data: unknown; context: unknown }) =>
        fn({ ...arg, data: parse(arg.data) }),
    };
    return chain;
  },
}));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/lib/pharmacy-service.server", () => ({ smartImportRepository: mocks.repo }));
vi.mock("@/lib/smart-import-memory.server", () => ({
  readSmartMemory: mocks.read,
  saveSmartMemory: mocks.save,
  forgetSmartMemory: mocks.forget,
}));
vi.mock("@/lib/openrouter.server", () => ({
  generateResponse: mocks.generate,
  responseText: (value: { text: string }) => value.text,
  AI_MODEL: "configured-model",
}));
vi.mock("@/lib/covlo-audit.server", () => ({
  admitCovloRequest: mocks.admit,
  finalizeCovloRequest: mocks.finalize,
  recordUncertainCovloRequest: mocks.uncertain,
}));
import {
  getSmartImportMemory,
  rememberSmartImportTask,
  planSmartImportTask,
} from "@/lib/smart-import-task.functions";
type Call = (args: unknown) => Promise<unknown>;
const scope = {
  pharmacyId: "00000000-0000-4000-8000-000000000001",
  branchId: "00000000-0000-4000-8000-000000000002",
};
const context = { userId: "authenticated-user", supabase: {} };
beforeEach(() => {
  vi.clearAllMocks();
  mocks.repo.mockResolvedValue({});
  mocks.read.mockResolvedValue([]);
  mocks.admit.mockResolvedValue("audit");
});
describe("Smart Import task memory and planner authorization", () => {
  it("denies inaccessible businesses before reading or saving memory", async () => {
    mocks.repo.mockRejectedValue(new Error("Permission denied"));
    await expect(
      (getSmartImportMemory as unknown as Call)({ data: scope, context }),
    ).rejects.toThrow("Permission denied");
    await expect(
      (rememberSmartImportTask as unknown as Call)({
        data: { ...scope, task: "Trim names", operations: [], confirmed: true },
        context,
      }),
    ).rejects.toThrow("Permission denied");
    expect(mocks.read).not.toHaveBeenCalled();
    expect(mocks.save).not.toHaveBeenCalled();
  });
  it("stores only reviewed rules with the authenticated user and exact tenant/branch scope", async () => {
    await (rememberSmartImportTask as unknown as Call)({
      data: {
        ...scope,
        task: "Use the original name for missing brand",
        operations: [{ kind: "copy", column: "brand_name", sourceColumn: "name" }],
        confirmed: true,
      },
      context,
    });
    expect(mocks.save).toHaveBeenCalledWith(
      context.supabase,
      context.userId,
      scope.pharmacyId,
      scope.branchId,
      expect.objectContaining({ task: "Use the original name for missing brand" }),
    );
    await expect(
      (rememberSmartImportTask as unknown as Call)({
        data: {
          ...scope,
          task: "Fill prices",
          operations: [{ kind: "fill_down", column: "selling_price", sourceColumn: null }],
          confirmed: true,
        },
        context,
      }),
    ).rejects.toThrow("Protected fields");
    expect(mocks.save).toHaveBeenCalledTimes(1);
  });
  it("rejects model plans for protected columns and never writes inventory or trains memory from model output", async () => {
    mocks.generate.mockResolvedValue({
      text: JSON.stringify({
        operations: [{ kind: "fill_down", column: "expiry_date", sourceColumn: null }],
        skipColumns: [], unresolved: [],
      }),
      usage: { promptTokens: 10, completionTokens: 10 },
    });
    await expect(
      (planSmartImportTask as unknown as Call)({
        data: {
          ...scope,
          task: "Fill all missing information",
          rows: [{ name: "Current item" }],
          useMemory: true,
        },
        context,
      }),
    ).rejects.toThrow("unsupported transformation");
    expect(mocks.save).not.toHaveBeenCalled();
    expect(mocks.finalize).toHaveBeenCalled();
  });
  it("sends current cells and authorized memory to the existing model, respecting memory opt-out", async () => {
    mocks.generate.mockResolvedValue({
      text: JSON.stringify({
        operations: [],
        skipColumns: [], unresolved: [{ column: "strength", reason: "No verified strength supplied" }],
      }),
      usage: { promptTokens: 10, completionTokens: 10 },
    });
    await (planSmartImportTask as unknown as Call)({
      data: {
        ...scope,
        task: "Review this upload",
        rows: [{ name: "Another task's item" }],
        useMemory: false,
      },
      context,
    });
    expect(mocks.read).not.toHaveBeenCalled();
    expect(JSON.parse(mocks.generate.mock.calls[0]?.[0].input)).toMatchObject({
      currentTask: "Review this upload",
      approvedPastTasks: [],
      rows: [{ name: "Another task's item" }],
    });
  });
});
