import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export interface InvoiceTableRow {
  /** Stable database record ID; invoice numbers are allocated by the server. */
  id: string;
  number: string;
  method: string;
  status: ReactNode;
  amount: number;
  detail?: ReactNode;
  actions?: ReactNode;
  includeInTotal?: boolean;
}

/** Adapted from https://21st.dev/@felipemenezes098/components/table-01. */
export function Table01({
  invoices = [],
  currency = "TZS",
  caption = "A list of your recent invoices.",
  emptyMessage = "No invoices yet.",
  className,
}: {
  invoices?: readonly InvoiceTableRow[];
  currency?: string;
  caption?: string;
  emptyMessage?: string;
  className?: string;
}) {
  const format = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: currency === "TZS" ? 0 : 2,
    maximumFractionDigits: 2,
  });
  const actions = invoices.some((invoice) => invoice.actions != null);
  const total = invoices.reduce(
    (sum, invoice) => sum + (invoice.includeInTotal === false ? 0 : invoice.amount),
    0,
  );
  return (
    <div className={cn("w-full max-w-2xl", className)}>
      <Table>
        <TableCaption>{caption}</TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead className="w-28">Invoice</TableHead>
            <TableHead>Method</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-right">Amount</TableHead>
            {actions && <TableHead className="text-right">Actions</TableHead>}
          </TableRow>
        </TableHeader>
        <TableBody>
          {invoices.map((invoice) => (
            <TableRow key={invoice.id}>
              <TableCell className="font-medium">
                <span className="whitespace-nowrap">{invoice.number}</span>
                {invoice.detail && (
                  <div className="mt-1 text-xs font-normal text-muted-foreground">
                    {invoice.detail}
                  </div>
                )}
              </TableCell>
              <TableCell className="whitespace-pre-line">{invoice.method}</TableCell>
              <TableCell className="text-muted-foreground">{invoice.status}</TableCell>
              <TableCell className="text-right tabular-nums whitespace-nowrap">
                {format.format(invoice.amount)}
              </TableCell>
              {actions && (
                <TableCell className="text-right">
                  <div className="flex flex-wrap gap-2 justify-end">{invoice.actions}</div>
                </TableCell>
              )}
            </TableRow>
          ))}
          {!invoices.length && (
            <TableRow>
              <TableCell
                colSpan={actions ? 5 : 4}
                className="py-10 text-center text-muted-foreground"
              >
                {emptyMessage}
              </TableCell>
            </TableRow>
          )}
        </TableBody>
        <TableFooter>
          <TableRow>
            <TableCell colSpan={3}>Total</TableCell>
            <TableCell className="text-right tabular-nums whitespace-nowrap">
              {format.format(total)}
            </TableCell>
            {actions && <TableCell />}
          </TableRow>
        </TableFooter>
      </Table>
    </div>
  );
}
export default Table01;
