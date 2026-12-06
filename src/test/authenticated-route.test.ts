import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getUser: vi.fn(),
  getSession: vi.fn(),
  continuity: vi.fn(),
  readOfflineIdentity: vi.fn(),
}));

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: unknown) => ({ options }),
  redirect: (options: unknown) => ({ redirect: options }),
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth: { getUser: mocks.getUser, getSession: mocks.getSession } },
}));
vi.mock("@/lib/continuity", () => ({ continuityRequest: mocks.continuity }));
vi.mock("@/lib/offline-auth", () => ({ readOfflineIdentity: mocks.readOfflineIdentity }));

import { Route } from "@/routes/_authenticated/route";

afterEach(() => {
  vi.clearAllMocks();
});

describe("authenticated route", () => {
  it("uses the stored Google session when the online user check has a network failure", async () => {
    const user = { id: "google-user" };
    mocks.getUser.mockRejectedValue(new TypeError("Failed to fetch"));
    mocks.getSession.mockResolvedValue({ data: { session: { user } }, error: null });
    mocks.continuity.mockResolvedValue({ enabled: false });

    const route = Route as unknown as {
      options: { beforeLoad: () => Promise<{ user: typeof user }> };
    };

    await expect(route.options.beforeLoad()).resolves.toEqual({ user });
    expect(mocks.getSession).toHaveBeenCalledOnce();
  });
});
