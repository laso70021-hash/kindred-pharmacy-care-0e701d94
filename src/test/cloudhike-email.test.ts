vi.mock("@/lib/email-recipient.server", () => ({ resolveEmailRecipientName: async () => "Issa" }));
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { sendAppEmail } from "@/lib/cloudhike-email.server";
const request = vi.fn();
beforeEach(() => {
  vi.stubEnv("EMAIL_API_URL", "https://email.example.test/api");
  vi.stubEnv("EMAIL_API_KEY", "private-test-key");
  vi.stubEnv("EMAIL_FROM", "");
  vi.stubGlobal("fetch", request);
  request.mockReset();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
it("routes all shared transactional emails to CloudHike using server-only credentials", async () => {
  request.mockResolvedValue(
    Response.json({
      results: [{ to: "recipient@example.test", id: "delivery", status: "queued" }],
    }),
  );
  await expect(
    sendAppEmail("recipient@example.test", "Subject", "Plain text", "message-key", "<p>HTML</p>", {
      replyTo: "reply@example.test",
    }),
  ).resolves.toEqual({ sent: true });
  expect(request).toHaveBeenCalledOnce();
  const [url, options] = request.mock.calls[0]!;
  expect(url).toBe("https://email.example.test/api/send");
  expect(options.headers["Idempotency-Key"]).toBe("message-key");
  expect(options.headers["x-api-key"]).toBe("private-test-key");
  expect(JSON.parse(options.body)).toMatchObject({
    to: "recipient@example.test",
    fromName: "Afyadawa",
    replyTo: "reply@example.test",
    text: expect.stringContaining("Hello Issa,"),
    html: expect.stringContaining("<p>HTML</p>"),
  });
  expect(options.body).not.toContain("private-test-key");
});
it("delivers standalone report HTML without adding the generic email shell", async () => {
  request.mockResolvedValue(
    Response.json({ results: [{ to: "owner@example.test", id: "report-delivery", status: "queued" }] }),
  );
  const report = "<!doctype html><html><body><header>Report header</header><main>Report body</main></body></html>";
  await sendAppEmail(
    "owner@example.test",
    "Daily Operational Report",
    "Daily Operational Report\n\nSales: TZS 100",
    "report-key",
    report,
    { standaloneHtml: true },
  );
  const body = JSON.parse(request.mock.calls[0]![1].body);
  expect(body.html).toBe(report);
  expect(body.html).not.toContain("Your pharmacy and supplier workspace");
  expect(body.text).toContain("Sales: TZS 100");
});
it.each([
  ["previous-project@cloudhike.dev", undefined],
  ["support@pharmacy.example", "support@pharmacy.example"],
])("selects the reset email sender for %s", async (setting, expected) => {
  vi.stubEnv("EMAIL_FROM", setting);
  request.mockResolvedValue(Response.json({ results: [{ id: "delivery", status: "queued" }] }));
  await sendAppEmail(
    "user@example.test",
    "Reset your Afyadawa password",
    "Reset link",
    "reset-key",
  );
  expect(JSON.parse(request.mock.calls[0]![1].body).from).toBe(expected);
  expect(request).toHaveBeenCalledOnce();
});
it("does not silently use another provider when CloudHike configuration is partial", async () => {
  vi.stubEnv("EMAIL_API_KEY", "");
  await expect(sendAppEmail("a@example.test", "Subject", "Text", "key")).rejects.toThrow(
    "incomplete",
  );
  expect(request).not.toHaveBeenCalled();
});
it("handles rate limiting without automatically sending duplicate mail", async () => {
  request.mockResolvedValue(new Response("", { status: 429 }));
  await expect(sendAppEmail("a@example.test", "Subject", "Text", "key")).rejects.toThrow("limit");
  expect(request).toHaveBeenCalledOnce();
});
it("does not call uncertain or rejected provider responses successful", async () => {
  request.mockResolvedValue(Response.json({ results: [{ id: "delivery", status: "failed" }] }));
  await expect(sendAppEmail("a@example.test", "Subject", "Text", "key")).rejects.toThrow(
    "did not confirm",
  );
});
it("requires CloudHike credentials for delivery", async () => {
  vi.stubEnv("EMAIL_API_URL", "");
  vi.stubEnv("EMAIL_API_KEY", "");
  await expect(sendAppEmail("a@example.test", "Subject", "Text", "key")).rejects.toThrow(
    "incomplete",
  );
  expect(request).not.toHaveBeenCalled();
});
