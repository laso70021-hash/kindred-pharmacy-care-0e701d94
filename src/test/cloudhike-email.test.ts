import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { sendAppEmail } from "@/lib/resend.server";
const request = vi.fn();
beforeEach(() => {
  vi.stubEnv("EMAIL_API_URL", "https://email.example.test/api");
  vi.stubEnv("EMAIL_API_KEY", "private-test-key");
  vi.stubEnv("EMAIL_FROM", "");
  vi.stubEnv("RESEND_API_KEY", "legacy-test-key");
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
  expect(options.headers["x-api-key"]).toBe("private-test-key");
  expect(JSON.parse(options.body)).toMatchObject({
    to: "recipient@example.test",
    fromName: "Afyadawa",
    replyTo: "reply@example.test",
    text: "Plain text",
    html: "<p>HTML</p>",
  });
  expect(options.body).not.toContain("private-test-key");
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
it("preserves existing production email delivery before the new environment is imported", async () => {
  vi.stubEnv("EMAIL_API_URL", "");
  vi.stubEnv("EMAIL_API_KEY", "");
  request.mockResolvedValue(Response.json({ id: "legacy-delivery" }));
  await sendAppEmail("a@example.test", "Subject", "Text", "key");
  expect(request.mock.calls[0]![0]).toBe("https://api.resend.com/emails");
});
