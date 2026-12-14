import { expect, it, vi } from "vitest";
import type postgres from "postgres";
import { createCloudhikeGoogle } from "@/lib/cloudhike-google.server";
const providerId = "abc123XY".repeat(4);
function fixture(
  options: {
    id?: string;
    sessionUserId?: string;
    flow?: boolean;
    subject?: string | null;
    verified?: boolean;
    expired?: boolean;
    status?: number;
  } = {},
) {
  let consumed = false;
  const query = vi.fn(async (parts: TemplateStringsArray, ..._values: unknown[]) => {
    const sql = parts.join("?");
    if (sql.startsWith("INSERT")) return [];
    if (sql.startsWith("UPDATE")) {
      if (consumed || options.flow === false) return [];
      consumed = true;
      return [{ state_hash: "consumed" }];
    }
    return options.subject === null
      ? []
      : [{ subject: options.subject ?? "verified-google-subject" }];
  });
  const transport = vi.fn(async (_url?: RequestInfo | URL, _options?: RequestInit) =>
    Response.json(
      {
        user: {
          id: options.id ?? providerId,
          email: "Same@example.invalid",
          emailVerified: options.verified !== false,
        },
        session: {
          userId: options.sessionUserId ?? options.id ?? providerId,
          expiresAt: new Date(Date.now() + (options.expired ? -60000 : 60000)).toISOString(),
        },
      },
      { status: options.status ?? 200 },
    ),
  );
  const google = createCloudhikeGoogle({
    db: query as unknown as postgres.Sql,
    origin: "https://app.example.invalid",
    url: "https://auth.example.invalid",
    publishableKey: "public-project-key",
    transport,
  });
  return { google, query, transport };
}
const state = "i".repeat(43),
  binding = "b".repeat(43),
  token = "t".repeat(32);
it("uses CloudHike's configured provider with a separate private application binding", async () => {
  const { google, query } = fixture();
  const start = await google.start();
  const target = new URL(start.url);
  expect(target.origin + target.pathname).toBe("https://auth.example.invalid/social/google");
  const callback = new URL(target.searchParams.get("to")!);
  expect(callback.origin + callback.pathname).toBe("https://app.example.invalid/auth");
  expect(callback.searchParams.get("native_google")).toHaveLength(43);
  expect(start.binding).toHaveLength(43);
  expect(query.mock.calls[0]?.[0].join("?")).toContain("cloudhike-google");
  expect(start.url).not.toContain(start.binding);
});
it("verifies the provider session and subject without matching email and rejects replay", async () => {
  const { google, query, transport } = fixture();
  expect(await google.complete(state, binding, token)).toEqual({
    subject: "verified-google-subject",
    email: "same@example.invalid",
  });
  expect(transport.mock.calls[0]).toMatchObject([
    "https://auth.example.invalid/get-session",
    {
      headers: { authorization: "Bearer " + token, "x-api-key": "public-project-key" },
      redirect: "error",
    },
  ]);
  expect(query.mock.calls.at(-1)?.[0].join("?")).toContain("\"providerId\"='google'");
  expect(query.mock.calls.at(-1)?.[0].join("?")).not.toContain("email");
  expect(query.mock.calls.at(-1)?.slice(1)).toEqual([providerId]);
  await expect(google.complete(state, binding, token)).rejects.toMatchObject({
    code: "GOOGLE_STATE_REJECTED",
  });
  expect(transport).toHaveBeenCalledTimes(1);
});
it("rejects missing, expired, consumed or unbound state before contacting CloudHike", async () => {
  const { google, transport } = fixture({ flow: false });
  await expect(google.complete(state, null, token)).rejects.toMatchObject({
    code: "GOOGLE_STATE_REJECTED",
  });
  await expect(google.complete(state, binding, token)).rejects.toMatchObject({
    code: "GOOGLE_STATE_REJECTED",
  });
  expect(transport).not.toHaveBeenCalled();
});
it.each([
  { verified: false },
  { expired: true },
  { status: 401 },
  { subject: null },
  { id: "" },
  { id: " " },
  { id: "x".repeat(257) },
  { sessionUserId: "another-user" },
])("rejects invalid sessions and missing provider subjects: %j", async (options) => {
  await expect(fixture(options).google.complete(state, binding, token)).rejects.toMatchObject({
    code: "GOOGLE_IDENTITY_REJECTED",
  });
});
it.each([
  { status: 503, code: "GOOGLE_UNAVAILABLE", expected: 503 },
  { status: 429, code: "GOOGLE_RATE_LIMITED", expected: 429 },
])(
  "distinguishes provider service failures from an invalid identity: %j",
  async ({ status, code, expected }) => {
    await expect(fixture({ status }).google.complete(state, binding, token)).rejects.toMatchObject({
      status: expected,
      code,
    });
  },
);
it("treats malformed upstream JSON as a provider failure without returning its content", async () => {
  const { google, transport } = fixture();
  transport.mockResolvedValueOnce(new Response("private upstream details", { status: 200 }));
  await expect(google.complete(state, binding, token)).rejects.toMatchObject({
    status: 503,
    code: "GOOGLE_UNAVAILABLE",
  });
});
