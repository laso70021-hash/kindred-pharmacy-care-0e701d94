import { appEmailTemplate } from "./app-email-template";
import { resolveEmailRecipientName } from "./email-recipient.server";
export const escapeEmail = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
/** Shared server-only sender for all transactional app messages. */
export async function sendAppEmail(
  to: string,
  subject: string,
  text: string,
  key: string,
  html?: string,
  options?: { replyTo?: string; recipientName?: string; standaloneHtml?: boolean },
) {
  const hostingerToken = process.env["HOSTINGER_MAIL_API_TOKEN"]?.trim();
  const hostingerMailboxId = process.env["HOSTINGER_MAILBOX_ID"]?.trim();
  const url = process.env["EMAIL_API_URL"];
  const emailKey = process.env["EMAIL_API_KEY"];
  const useHostinger = Boolean(hostingerToken || hostingerMailboxId);
  if (useHostinger && (!hostingerToken || !hostingerMailboxId))
    throw new Error("Hostinger email configuration is incomplete.");
  if (!useHostinger && (!url || !emailKey))
    throw new Error("CloudHike email configuration is incomplete.");
  if (!useHostinger) {
    const endpoint = new URL(url!);
    if (endpoint.protocol !== "https:") throw new Error("CloudHike email URL must use HTTPS.");
  }
  const name = options?.recipientName ?? (await resolveEmailRecipientName(to));
  const message = appEmailTemplate({
    to,
    name: name ?? null,
    subject,
    text,
    ...(html ? { html } : {}),
    ...(options?.standaloneHtml ? { standalone: true } : {}),
  });

  if (useHostinger) {
    const response = await fetch(
      `https://api.mail.hostinger.com/api/v1/mailboxes/${encodeURIComponent(hostingerMailboxId!)}/send`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${hostingerToken}`,
        },
        body: JSON.stringify({
          to: [to],
          displayName: "Afyadawa",
          subject: subject.replace(/[\r\n]+/g, " ").slice(0, 200),
          text: message.text,
          html: message.html,
        }),
      },
    );
    if (!response.ok) {
      if (response.status === 429)
        throw new Error("Hostinger email sending limit reached. Please retry later.");
      throw new Error(
        `Hostinger email was not accepted (${response.status}). Please retry from the original action.`,
      );
    }
    return { sent: true };
  }

  // CloudHike selects its own project address from the authenticated email service.
  const sender = process.env["EMAIL_FROM"]?.trim();
  const response = await fetch(url!.replace(/\/$/, "") + "/send", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": emailKey!,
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
