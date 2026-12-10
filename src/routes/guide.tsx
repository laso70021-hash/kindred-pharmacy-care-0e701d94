import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/guide")({
  head: () => ({ meta: [{ title: "Platform user guide | Afyadawa" }] }),
  component: UserGuide,
});

const topics = [
  {
    id: "getting-started",
    title: "Getting started",
    steps: [
      "Sign in with the account you use for your business. New business owners can choose Register your business on the sign-in page, select an account type and plan, and submit their details for review.",
      "If a colleague invited you, sign in with the invited email address and accept the invitation. Open your assigned workspace and check the branch shown at the top.",
      "If a tool is missing from your sidebar, ask your workspace administrator to check your role and branch assignment.",
    ],
  },
  {
    id: "pharmacy",
    title: "Make a pharmacy sale",
    steps: [
      "Open POS and check the branch. If the till is locked, open a shift for your account at that branch.",
      "Search for a product or scan its barcode. Add it to the current sale, check the quantity and total, then select the payment method. For cash, enter the amount received.",
      "Charge the sale and check the receipt. To find the transaction later, open Sales and select the date of the sale.",
    ],
  },
  {
    id: "supplier",
    title: "Fulfil a supplier order",
    steps: [
      "Open Product Catalogue to check the ordered items, then check Inventory Availability for stock at the warehouse.",
      "Open Purchase Orders and select the order. Check the buyer, quantities and delivery details. For a supplier-created order awaiting customer approval, wait for the buyer to approve it.",
      "Use the available status action as you prepare, dispatch and deliver the goods. The receiving pharmacy confirms receipt in Supplier orders.",
    ],
  },
  {
    id: "bulk-import",
    title: "Import stock from a file",
    steps: [
      "Open Bulk Imports in a pharmacy or Bulk Import in a supplier workspace. Select Products and the branch that should receive the stock.",
      "Choose your file. For Excel workbooks with multiple sheets, select the worksheet. For a photo or PDF, check the product rows Covlo extracts. You can also choose Import Google Sheet and paste a spreadsheet link.",
      "For a spreadsheet, match the file columns to the product fields and select Preview and validate. Check names, quantities, units, prices, batch numbers and expiry dates against your source.",
      "Correct flagged rows or exclude them from this import. Confirm the import when the preview is accurate, then check Import history for the result.",
    ],
  },
];

function UserGuide() {
  return (
    <main className="min-h-screen bg-slate-50 px-5 py-10 text-slate-900">
      <article className="mx-auto max-w-3xl space-y-6">
        <a href="/" className="text-sm font-semibold text-blue-700">
          ← Afyadawa home
        </a>
        <h1 className="text-3xl font-bold">Platform user guide</h1>
        <nav aria-label="Guide topics" className="flex flex-wrap gap-x-5 gap-y-2">
          {topics.map((topic) => (
            <a className="text-sm text-blue-700 underline" key={topic.id} href={"#" + topic.id}>
              {topic.title}
            </a>
          ))}
        </nav>
        {topics.map((topic) => (
          <section
            key={topic.id}
            id={topic.id}
            className="scroll-mt-6 rounded-xl border border-slate-200 bg-white p-6"
          >
            <h2 className="text-xl font-bold">{topic.title}</h2>
            <ol className="mt-4 list-decimal space-y-3 pl-5 leading-relaxed">
              {topic.steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          </section>
        ))}
        <a
          href="/auth"
          className="inline-block rounded-lg bg-blue-600 px-4 py-2 font-semibold text-white"
        >
          Sign in to Afyadawa
        </a>
      </article>
    </main>
  );
}
