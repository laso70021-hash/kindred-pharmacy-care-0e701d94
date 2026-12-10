import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { SalesLineDetails } from "@/components/workspace/SalesLineDetails";
import type { DailySale } from "@/lib/daily-dashboard";
afterEach(cleanup);
it("paginates line items and preserves the source identity when opening a sale", () => {
  const sales: DailySale[] = [
    {
      id: "original-order",
      channel: "wholesale",
      number: "WO-123",
      total: 1200,
      at: "2026-12-09T10:00:00Z",
      userId: "employee",
      sellerName: "Original seller",
      customerId: "hospital",
      customerName: "Hospital customer",
      method: "bank",
      status: "completed",
      shiftId: null,
      items: Array.from({ length: 12 }, (_, i) => ({
        productId: `p-${i}`,
        name: `Medicine ${String(i).padStart(2, "0")}`,
        quantity: 2,
        unitPrice: 50,
        amount: 100,
      })),
    },
  ];
  const open = vi.fn();
  render(<SalesLineDetails sales={sales} timezone="Africa/Dar_es_Salaam" onReturn={open} />);
  expect(screen.getByText("Showing 1 to 10 of 12 entries")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Next" }));
  expect(screen.getByText("Medicine 11")).toBeInTheDocument();
  expect(screen.getByText("Showing 11 to 12 of 12 entries")).toBeInTheDocument();
  fireEvent.change(screen.getByRole("searchbox", { name: "Search sales details" }), {
    target: { value: "Medicine 00" },
  });
  expect(screen.getByText("Showing 1 to 1 of 1 entries")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "View sale / returns" }));
  expect(open).toHaveBeenCalledWith({ id: "original-order", channel: "wholesale" });
  fireEvent.change(screen.getByRole("searchbox", { name: "Search sales details" }), {
    target: { value: "" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Product name" }));
  expect(within(screen.getAllByRole("row")[1]!).getByText("Medicine 00")).toBeInTheDocument();
});
