import { BRAND } from "./brand";
const escape = (value: string) => value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export function emailRecipientLabel(email: string, name?: string | null) {
  return (
    name?.trim() ||
    email
      .split("@")[0]!
      .replace(/[._+-]+/g, " ")
      .trim() ||
    "AfyaDawa user"
  );
}
export function appEmailTemplate(input: {
  to: string;
  name?: string | null;
  subject: string;
  text: string;
  html?: string;
  standalone?: boolean;
}) {
  const name = emailRecipientLabel(input.to, input.name);
  if (input.standalone && input.html) return { text: input.text, html: input.html };
  const htmlBody = input.html?.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i)?.[1] ?? input.html;
  const action = [...input.text.matchAll(/https?:\/\/[^\s<>]+/g)]
    .map((m) => m[0])
    .find((link) => {
      try {
        const u = new URL(link);
        return (
          u.protocol === "https:" &&
          (u.hostname === "afyadawa.co.tz" || u.hostname.endsWith(".afyadawa.co.tz"))
        );
      } catch {
        return false;
      }
    });
  const label = /reset|password/i.test(input.subject)
    ? "Set your password"
    : /verify|confirm/i.test(input.subject)
      ? "Verify your email"
      : /invit|join/i.test(input.subject)
        ? "Open invitation"
        : "Open AfyaDawa";
  const content =
    htmlBody ??
    input.text
      .split(/\n\s*\n/)
      .map(
        (p) =>
          `<p style="margin:0 0 18px;line-height:1.7;overflow-wrap:anywhere">${escape(p).replace(/\n/g, "<br>")}</p>`,
      )
      .join("");
  return {
    text: `Hello ${name},\n\n${input.text}\n\nAfyaDawa\n${BRAND.website}\nSupport: ${BRAND.supportEmail}`,
    html: `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;background:#f4f6fa;font-family:Arial,Helvetica,sans-serif;color:#152238"><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" style="padding:28px 12px"><table role="presentation" width="640" cellspacing="0" cellpadding="0" style="width:100%;max-width:640px;background:white;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden"><tr><td style="background:#101b32;padding:26px 30px"><a href="${BRAND.website}" style="color:white;font-size:26px;font-weight:bold;text-decoration:none"><img src="${escape(new URL(BRAND.logoWhiteUrl, BRAND.website).href)}" alt="AfyaDawa" width="200" style="display:block;max-width:100%;height:auto;border:0" /></a><p style="color:#cbd5e1;font-size:13px;margin:8px 0 0">Your pharmacy and supplier workspace</p></td></tr><tr><td style="padding:30px"><h1 style="font-size:23px;line-height:1.4;margin:0 0 20px">${escape(input.subject)}</h1><p style="font-size:16px;margin:0 0 22px">Hello <strong>${escape(name)}</strong>,</p><div style="font-size:14px;line-height:1.7">${content}</div>${action && !htmlBody ? `<table role="presentation" cellspacing="0" cellpadding="0" style="margin:24px 0"><tr><td style="background:#155bff;border-radius:9px"><a href="${escape(action)}" style="display:inline-block;padding:14px 24px;color:white;text-decoration:none;font-weight:bold">${label}</a></td></tr></table>` : ""}</td></tr><tr><td style="padding:22px 30px;border-top:1px solid #e2e8f0;background:#f8fafc;color:#64748b;font-size:12px;line-height:1.8">Sent to ${escape(input.to)} by AfyaDawa.<br>Need help? <a href="mailto:${BRAND.supportEmail}" style="color:#155bff">${BRAND.supportEmail}</a><br><a href="${BRAND.website}" style="color:#155bff">www.afyadawa.co.tz</a></td></tr></table></td></tr></table></body></html>`,
  };
}
