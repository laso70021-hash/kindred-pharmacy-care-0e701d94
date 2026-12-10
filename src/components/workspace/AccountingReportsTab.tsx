import { useState } from "react";
import type { Workspace } from "@/lib/pharmacy-types";
import type { DateRange } from "@/lib/date-range";
import { DateRangeFilter } from "@/components/dashboard/DateRangeFilter";
import { ExpensesTab } from "./ExpensesTab";
import { PettyCashTab } from "./PettyCashTab";
import { ghostBtn } from "./ws-ui";
export function AccountingReportsTab({
  ws,
  userId,
  range,
  onRangeChange,
}: {
  ws: Workspace;
  userId: string;
  range: DateRange | null;
  onRangeChange: (r: DateRange | null) => void;
}) {
  const [tab, setTab] = useState<"expenses" | "cash">("expenses");
  return (
    <div className="space-y-4">
      <h2 className="text-xl font-black text-slate-900">Accounting reports</h2>
      <nav aria-label="Accounting reports" className="flex gap-2">
        {(["expenses", "cash"] as const).map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={tab === id}
            className={ghostBtn}
            onClick={() => setTab(id)}
          >
            {id === "expenses" ? "Expense report" : "Petty cash report"}
          </button>
        ))}
      </nav>
      {tab === "expenses" ? (
        <>
          <DateRangeFilter value={range} onChange={onRangeChange} />
          <ExpensesTab ws={ws} userId={userId} range={range} readOnly />
        </>
      ) : (
        <PettyCashTab ws={ws} readOnly />
      )}
    </div>
  );
}
