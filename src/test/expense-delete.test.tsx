import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ExpenseDeleteAction } from "@/components/common/ExpenseDeleteAction";
const remove = vi.hoisted(() => vi.fn(async () => ({ deleted: true })));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/expense.functions", () => ({ deleteRecordedExpense: remove }));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
it("requires a deliberate confirmation and refreshes expenses only after server success", async () => {
  const refreshed = vi.fn();
  render(
    <ExpenseDeleteAction
      expense={{ id: "expense", category: "Transport", amount: 25000, description: "Delivery" }}
      onDeleted={refreshed}
    />,
  );
  fireEvent.click(screen.getByLabelText("Delete expense Delivery"));
  expect(screen.getByRole("button", { name: "Delete expense" })).toBeDisabled();
  fireEvent.change(screen.getByLabelText("Expense deletion confirmation"), {
    target: { value: "DELETE" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Delete expense" }));
  await waitFor(() =>
    expect(remove).toHaveBeenCalledWith({ data: { id: "expense", confirmation: "DELETE" } }),
  );
  await waitFor(() => expect(refreshed).toHaveBeenCalledOnce());
});
