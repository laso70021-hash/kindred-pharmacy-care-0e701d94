import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const schema = z.object({
  full_name: z.string().trim().min(1).max(120),
  email: z.string().trim().email().max(200),
  phone: z.string().trim().max(40).optional().nullable(),
  business_name: z.string().trim().max(160).optional().nullable(),
  message: z.string().trim().min(1).max(2000),
});

const OWNER = "info@swahivo.com";
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Saves a homepage contact message and uses the shared server email transport. */
export const submitContact = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => schema.parse(input))
  .handler(async ({ data }) => {
    const { getRequest } = await import("@tanstack/react-start/server");
    const { primaryRuntime } = await import("./primary-runtime.server");
    const runtime = primaryRuntime(getRequest());
    if (!(await runtime.isActive())) throw new Error("Contact service is unavailable");
    const contactId = crypto.randomUUID();
    await runtime.db.begin(async (tx) => {
      await tx`select set_config('request.jwt.claim.sub','',true),set_config('request.jwt.claim.role','anon',true),set_config('afyadawa.rpc_definer','off',true)`;
      await tx`insert into public.contact_submissions(id,full_name,email,message,phone,business_name) values(${contactId},${data.full_name},${data.email},${data.message},${data.phone || null},${data.business_name || null})`;
    });

    const { sendAppEmail } = await import("./cloudhike-email.server");
    const n = esc(data.full_name);
    const rows = [
      ["Name", data.full_name],
      ["Email", data.email],
      ["Phone", data.phone || "—"],
      ["Business", data.business_name || "—"],
    ]
      .map(
        ([k, v]) =>
          `<tr><td style="padding:4px 12px 4px 0;color:#64748b">${k}</td><td><b>${esc(v!)}</b></td></tr>`,
      )
      .join("");
    const deliveries = await Promise.allSettled([
      sendAppEmail(
        OWNER,
        `New contact message from ${data.full_name}`,
        data.message,
        `contact-owner:${contactId}`,
        `<div style="font-family:Arial,sans-serif"><h2 style="color:#1d4ed8">New website message</h2><table>${rows}</table><p style="white-space:pre-wrap;background:#f1f5f9;padding:12px;border-radius:8px">${esc(data.message)}</p></div>`,
        { replyTo: data.email },
      ),
      sendAppEmail(
        data.email,
        "We received your message — Afyadawa",
        "We received your message and our team will contact you soon.",
        `contact-confirm:${contactId}`,
        `<div style="font-family:Arial,sans-serif"><h2 style="color:#1d4ed8">Thank you, ${n}</h2><p>We received your message and our team will contact you soon.</p><p>Call us: 0771 888 881 · 0674 766 586<br/>Email: ${OWNER}</p></div>`,
        { recipientName: data.full_name },
      ),
    ]);
    deliveries.forEach((delivery, index) => {
      if (delivery.status === "rejected")
        console.warn("Contact email delivery unconfirmed", {
          contactId,
          notification: index === 0 ? "team" : "confirmation",
        });
    });
    return {
      ok: true,
      emailsAccepted: deliveries.every((delivery) => delivery.status === "fulfilled"),
    };
  });
