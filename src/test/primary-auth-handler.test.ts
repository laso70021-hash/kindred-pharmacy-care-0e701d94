import { beforeEach, expect, it, vi } from "vitest";
import { handlePrimaryAuth } from "@/lib/primary-auth-handler.server";

const mocks = vi.hoisted(() => ({ primaryRuntime: vi.fn() }));
vi.mock("@/lib/primary-runtime.server", () => ({ primaryRuntime: mocks.primaryRuntime }));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.primaryRuntime.mockReturnValue({
    ensureBusinessHost: vi.fn().mockResolvedValue(null),
    isActive: vi.fn().mockResolvedValue(true),
    preview: false,
    businessSlug: null,
    sessions: {
      password: vi.fn().mockResolvedValue({
        token: "a".repeat(43),
        csrf: "b".repeat(43),
        user: { id: "00000000-0000-4000-8000-000000000001", email: "owner@example.test" },
      }),
    },
    permissions: { bootstrap: vi.fn().mockRejectedValue(Object.assign(new Error("database timeout"), { code: "57014" })) },
  });
});

it("keeps a verified password sign-in successful when the optional bootstrap snapshot times out", async () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const response = await handlePrimaryAuth(new Request("https://www.afyadawa.co.tz/api/cloudhike-auth", {
    method: "POST",
    headers: {
      origin: "https://www.afyadawa.co.tz",
      "content-type": "application/json",
    },
    body: JSON.stringify({ action: "password", email: "owner@example.test", password: "correct-password" }),
  }));

  expect(response.status).toBe(200);
  expect(response.headers.get("set-cookie")).toContain("afyadawa_primary_session=");
  await expect(response.json()).resolves.toMatchObject({
    user: { email: "owner@example.test" },
    csrf: "b".repeat(43),
  });
  expect(warn).toHaveBeenCalledWith(
    "Auth bootstrap snapshot unavailable; using authenticated profile reads.",
    "57014",
  );
  warn.mockRestore();
});
