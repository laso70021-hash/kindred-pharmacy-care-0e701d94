import Table01 from "@/components/ui/table-01";

// Display-only examples. Live invoices always use their database IDs and numbers.
const invoices = [
  { method: "Credit Card", status: "Paid", amount: 1200 },
  { method: "PayPal", status: "Pending", amount: 640 },
  { method: "Bank Transfer", status: "Paid", amount: 320 },
  { method: "Credit Card", status: "Overdue", amount: 980 },
].map((invoice, index) => ({
  ...invoice,
  id: `demo-invoice-${index + 1}`,
  number: `INV${String(index + 1).padStart(3, "0")}`,
}));

export default function Default() {
  return (
    <div className="flex w-full items-center justify-center p-4 sm:p-8">
      <Table01 invoices={invoices} currency="USD" />
    </div>
  );
}
