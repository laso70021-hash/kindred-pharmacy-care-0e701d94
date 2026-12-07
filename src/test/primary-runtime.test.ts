import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { primaryConnectionParameters } from "@/lib/primary-database-options";
import { primaryAuthMessage } from "@/lib/primary-auth-messages";

const mocks = vi.hoisted(() => ({ postgres: vi.fn(), query: vi.fn(), managedGoogle: vi.fn() }));
vi.mock("@/lib/cloudhike-google.server", () => ({ createCloudhikeGoogle: mocks.managedGoogle }));
vi.mock("postgres", () => ({ default: mocks.postgres }));
vi.mock("@/lib/primary-session.server", () => ({ createPrimarySessions: vi.fn() }));
vi.mock("@/lib/primary-google.server", () => ({ createPrimaryGoogle: vi.fn() }));
vi.mock("@/lib/primary-permissions.server", () => ({ createPrimaryPermissions: vi.fn() }));
vi.mock("@/lib/native-accounts.server", () => ({ nativeAccounts: vi.fn() }));
vi.mock("@/lib/native-staff-invitations.server", () => ({ nativeStaffInvitations: vi.fn() }));
vi.mock("@/lib/cloudhike-email.server", () => ({ sendAppEmail: vi.fn() }));
import { primaryRuntime } from "@/lib/primary-runtime.server";

beforeEach(() => {
  mocks.postgres.mockReturnValue(mocks.query);
  mocks.query.mockResolvedValue([{ mode: "active", source_project: "test-project" }]);
  vi.stubEnv("CLOUDHIKE_AUTH_DEVELOPMENT", "0");
  vi.stubEnv("CLOUDHIKE_AUTH_LOCAL_PREVIEW", "0");
  vi.stubEnv("CLOUDHIKE_PRIMARY_ENABLED", "1");
  vi.stubEnv("CLOUDHIKE_SOURCE_PROJECT_ID", "test-project");
  vi.stubEnv(
    "CLOUDHIKE_DATABASE_URL",
    `postgres://pool.example.invalid/native-${crypto.randomUUID()}`,
  );
  vi.stubEnv("CLOUDHIKE_AUTH_ORIGIN", "https://app.example.invalid");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe("native deployment authentication", () => {
  it("accepts CloudHike's documented AUTH_URL and AUTH_PUBLISHABLE_KEY names", async () => {
    vi.stubEnv("CLOUDHIKE_AUTH_URL", undefined);
    vi.stubEnv("CLOUDHIKE_AUTH_PUBLISHABLE_KEY", undefined);
    vi.stubEnv("AUTH_URL", "https://auth.example.invalid/api/auth-service/project");
    vi.stubEnv("AUTH_PUBLISHABLE_KEY", "documented-public-key");
    const runtime = primaryRuntime(new Request("https://app.example.invalid/api/cloudhike-auth"));
    expect(runtime.usesManagedGoogle).toBe(true);
    runtime.managedGoogle();
    expect(mocks.managedGoogle).toHaveBeenCalledWith(
      expect.objectContaining({
        url: "https://auth.example.invalid/api/auth-service/project",
        publishableKey: "documented-public-key",
      }),
    );
  });
  it("keeps explicitly configured project-prefixed settings ahead of generic auth variables", async () => {
    vi.stubEnv("CLOUDHIKE_AUTH_URL", "https://selected.example.invalid");
    vi.stubEnv("CLOUDHIKE_AUTH_PUBLISHABLE_KEY", "selected-public-key");
    vi.stubEnv("AUTH_URL", "https://other.example.invalid");
    vi.stubEnv("AUTH_PUBLISHABLE_KEY", "other-public-key");
    const runtime = primaryRuntime(new Request("https://app.example.invalid/api/cloudhike-auth"));
    runtime.managedGoogle();
    expect(mocks.managedGoogle).toHaveBeenCalledWith(
      expect.objectContaining({
        url: "https://selected.example.invalid",
        publishableKey: "selected-public-key",
      }),
    );
  });
  it("omits unsupported startup GUCs on production pools", () => {
    primaryRuntime(new Request("https://app.example.invalid/api/cloudhike-auth"));
    expect(mocks.postgres).toHaveBeenCalledTimes(2);
    for (const [, options] of mocks.postgres.mock.calls) {
      expect(options.connection).toHaveProperty("application_name");
      expect(options.connection).not.toHaveProperty("statement_timeout");
    }
    expect(primaryConnectionParameters("local-test", true).statement_timeout).toBe(15000);
  });
  it("refuses a mismatched site origin before opening any database pool", () => {
    expect(() =>
      primaryRuntime(new Request("https://other.example.invalid/api/cloudhike-auth")),
    ).toThrow(expect.objectContaining({ code: "AUTH_ORIGIN_MISMATCH" }));
    expect(mocks.postgres).not.toHaveBeenCalled();
  });
  it("does not allow deployment to use localhost-only development settings", () => {
    vi.stubEnv("CLOUDHIKE_AUTH_DEVELOPMENT", "1");
    vi.stubEnv("CLOUDHIKE_DEVELOPMENT_DATABASE_URL", "postgres://dev.example.invalid/native");
    expect(() =>
      primaryRuntime(new Request("https://app.example.invalid/api/cloudhike-auth")),
    ).toThrow(expect.objectContaining({ code: "DEVELOPMENT_LOCALHOST_ONLY" }));
    expect(mocks.postgres).not.toHaveBeenCalled();
  });
  it("identifies missing native tables without exposing database details", async () => {
    mocks.query.mockRejectedValue(
      Object.assign(new Error("private database detail"), { code: "42P01" }),
    );
    const runtime = primaryRuntime(new Request("https://app.example.invalid/api/cloudhike-auth"));
    await expect(runtime.isActive()).rejects.toMatchObject({
      code: "NATIVE_BACKEND_NOT_READY",
      status: 503,
    });
  });
  it("requires a verified active production gate", async () => {
    mocks.query.mockResolvedValue([{ mode: "preparing", source_project: "test-project" }]);
    await expect(
      primaryRuntime(new Request("https://app.example.invalid/api/cloudhike-auth")).isActive(),
    ).resolves.toBe(false);
  });
  it("keeps configuration errors actionable and unexpected failures generic", () => {
    expect(primaryAuthMessage("AUTH_ORIGIN_NOT_CONFIGURED", 503)).toContain(
      "not configured for this website",
    );
    expect(primaryAuthMessage("NATIVE_BACKEND_NOT_READY", 503)).toContain("not been set up");
    expect(primaryAuthMessage("MIGRATION_NOT_ACTIVATED", 503)).toContain("not been activated");
    expect(primaryAuthMessage("AUTH_UNAVAILABLE", 503)).toBe(
      "Sign-in is temporarily unavailable. Try again shortly.",
    );
  });
});
