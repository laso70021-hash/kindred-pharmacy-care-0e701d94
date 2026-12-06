export const escapeEmail = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
/** Shared server-only sender. CloudHike credentials take precedence during cutover. */
export async function sendAppEmail(
  to: string,
  subject: string,
  text: string,
  key: string,
  html?: string,
  options?: { replyTo?: string },
) {
  const url = process.env["EMAIL_API_URL"];
  const emailKey = process.env["EMAIL_API_KEY"];
  if (url || emailKey) {
    if (!url || !emailKey) throw new Error("CloudHike email configuration is incomplete.");
    const endpoint = new URL(url);
    if (endpoint.protocol !== "https:") throw new Error("CloudHike email URL must use HTTPS.");
    const response = await fetch(url.replace(/\/$/, "") + "/send", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": emailKey,
        "Idempotency-Key": key,
      },
      body: JSON.stringify({
        to,
        subject: subject.replace(/[\r\n]+/g, " ").slice(0, 200),
        text,
        ...(html ? { html } : {}),
        fromName: "Afyadawa",
        replyTo: options?.replyTo ?? "info@swahivo.com",
        ...(process.env["EMAIL_FROM"] ? { from: process.env["EMAIL_FROM"] } : {}),
      }),
    });
    if (!response.ok) {
      if (response.status === 429)
        throw new Error("CloudHike email sending limit reached. Please retry later.");
      throw new Error(
        `CloudHike email was not accepted (${response.status}). Please retry from the original action.`,
      );
    }
    const result = await response.json();
    if (
      !Array.isArray(result?.results) ||
      result.results.length !== 1 ||
      !result.results[0]?.id ||
      typeof result.results[0]?.status !== "string" ||
      /failed|rejected|bounced|suppressed|cancelled|refused/i.test(result.results[0].status)
    )
      throw new Error(
        "CloudHike did not confirm email acceptance. Check delivery logs before retrying.",
      );
    return { sent: true };
  }
  // Keep existing production delivery working until the new environment is imported.
  const apiKey = process.env["RESEND_API_KEY"];
  if (!apiKey) throw new Error("Email sending is not configured.");
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "Idempotency-Key": key,
    },
    body: JSON.stringify({
      from: "Afyadawa <info@swahivo.com>",
      to: [to],
      reply_to: options?.replyTo ?? "info@swahivo.com",
      subject,
      text,
      ...(html ? { html } : {}),
    }),
  });
  if (!response.ok)
    throw new Error(`Email was not sent (${response.status}). The record is saved; please resend.`);
  return { sent: true };
}
