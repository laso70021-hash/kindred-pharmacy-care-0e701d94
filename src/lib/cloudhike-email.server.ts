import { appEmailTemplate } from "./app-email-template";
import { resolveEmailRecipientName } from "./email-recipient.server";
export const escapeEmail = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
/** Shared server-only sender. All transactional messages use CloudHike. */
export async function sendAppEmail(
  to: string,
  subject: string,
  text: string,
  key: string,
  html?: string,
  options?: { replyTo?: string; recipientName?: string; standaloneHtml?: boolean },
) {
  const url = process.env["EMAIL_API_URL"];
  const emailKey = process.env["EMAIL_API_KEY"];
  if (!url || !emailKey) throw new Error("CloudHike email configuration is incomplete.");
  const endpoint = new URL(url);
  if (endpoint.protocol !== "https:") throw new Error("CloudHike email URL must use HTTPS.");
  // CloudHike selects its own project address from the authenticated email service.
  const sender = process.env["EMAIL_FROM"]?.trim();
  const name = options?.recipientName ?? (await resolveEmailRecipientName(to));
  const message = appEmailTemplate({
    to,
    name: name ?? null,
    subject,
    text,
    ...(html ? { html } : {}),
    ...(options?.standaloneHtml ? { standalone: true } : {}),
  });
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
      text: message.text,
      html: message.html,
      fromName: "Afyadawa",
      replyTo: options?.replyTo ?? "info@swahivo.com",
      ...(sender && !/@cloudhike\.dev$/i.test(sender) ? { from: sender } : {}),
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
