import { Temporal } from "@js-temporal/polyfill";
import { z } from "zod";
export const customerStatementSchema = z.object({
  customer: z.object({
    id: z.string(),
    name: z.string(),
    phone: z.string().nullable(),
    email: z.string().nullable(),
    address: z.string().nullable(),
  }),
  issuer: z.object({
    name: z.string(),
    address: z.string().nullable(),
    city: z.string().nullable(),
    phone: z.string().nullable(),
  }),
  opening: z.coerce.number(),
  debits: z.coerce.number(),
  credits: z.coerce.number(),
  closing: z.coerce.number(),
  generated_at: z.string(),
  entries: z.array(
    z.object({
      id: z.string(),
      order_id: z.string(),
      at: z.string(),
      kind: z.string(),
      reference: z.string().nullable(),
      order_number: z.string(),
      debit: z.coerce.number(),
      credit: z.coerce.number(),
      balance: z.coerce.number(),
    }),
  ),
});
export type CustomerStatement = z.infer<typeof customerStatementSchema>;
export function statementBounds(from: string, to: string, timezone: string) {
  if (from && to && from > to) throw Error("The start date must be on or before the end date.");
  return {
    from: from
      ? Temporal.PlainDate.from(from).toZonedDateTime(timezone).toInstant().toString()
      : null,
    to: to
      ? Temporal.PlainDate.from(to)
          .add({ days: 1 })
          .toZonedDateTime(timezone)
          .toInstant()
          .toString()
      : null,
  };
}
export function statementCsv(data: CustomerStatement) {
  const cell = (v: string | number) =>
    '"' +
    (typeof v === "string" && /^[\s]*[=+\-@]/.test(v) ? "'" + v : String(v)).replaceAll('"', '""') +
    '"';
  return [
    ["Customer statement", data.issuer.name],
    ["Customer", data.customer.name, data.customer.id],
    ["Generated", data.generated_at],
    ["Date", "Type", "Reference", "Order", "Charges (TZS)", "Credits (TZS)", "Balance (TZS)"],
    ["", "Opening balance", "", "", 0, 0, data.opening],
    ...data.entries.map((e) => [
      e.at,
      e.kind,
      e.reference ?? "",
      e.order_number,
      e.debit,
      e.credit,
      e.balance,
    ]),
    ["", "Closing balance", "", "", data.debits, data.credits, data.closing],
  ]
    .map((row) => row.map(cell).join(","))
    .join("\r\n");
}
