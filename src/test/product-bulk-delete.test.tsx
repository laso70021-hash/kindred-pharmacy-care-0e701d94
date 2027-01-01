import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ProductsCanvas } from "@/components/workspace/ProductsCanvas";
import { DeleteProductsDialog } from "@/components/workspace/DeleteProductsDialog";
import type { WsProduct } from "@/lib/pharmacy-types";

vi.mock("@/components/common/ProductImage", () => ({ ProductImage: () => null }));
const product = (n: number): WsProduct => ({
  id: `p${n}`,
  name: `Medicine ${n}`,
  sku: `SKU${n}`,
  generic_name: "",
  category: "General",
  barcode: "",
  dosage_form: "Tablet",
  strength: "",
  cost_price: 0,
  selling_price: 0,
  min_stock_level: 0,
  is_active: true,
  is_prescription_required: false,
  image_path: null,
  image_src: null,
  stock: 0,
  stock_by_branch: { a: 0 },
  branch_ids: ["a"],
  nearest_expiry: null,
  created_at: "2026-11-26",
});
const products = Array.from({ length: 23 }, (_, i) => product(i + 1));
const props = {
  products,
  batches: [],
  branches: [
    { id: "a", name: "HQ" },
    { id: "b", name: "Pongwe" },
  ],
  branch: "a",
  allowAll: true,
  onBranchChange: vi.fn(),
  onEdit: vi.fn(),
  onStock: vi.fn(),
  editable: true,
};
afterEach(() => cleanup());
describe("inventory bulk deletion selection", () => {
  it("keeps explicit selections across pages and submits only the selected products", () => {
    const remove = vi.fn();
    render(<ProductsCanvas {...props} onBulkDelete={remove} />);
    fireEvent.click(screen.getByLabelText("Select Medicine 1 (SKU1)"));
    fireEvent.click(screen.getByText("Next", { selector: "button" }));
    fireEvent.click(screen.getByLabelText("Select Medicine 7 (SKU7)"));
    fireEvent.click(screen.getByText("Delete selected (2)", { selector: "button" }));
    expect(remove).toHaveBeenCalledWith([products[0], products[6]]);
  });
  it("selects all matching products beyond the current page and clears after filter changes", () => {
    const remove = vi.fn();
    render(<ProductsCanvas {...props} onBulkDelete={remove} />);
    fireEvent.click(screen.getByText("Select all matching (23)", { selector: "button" }));
    fireEvent.click(screen.getByText("Delete selected (23)", { selector: "button" }));
    expect(remove).toHaveBeenCalledWith(expect.arrayContaining(products));
    expect(remove.mock.calls[0]?.[0]).toHaveLength(23);
    fireEvent.change(screen.getByPlaceholderText("Search products by name, SKU or barcode..."), {
      target: { value: "Medicine 23" },
    });
    expect(screen.getByText("Delete selected (0)", { selector: "button" })).toBeDisabled();
    expect(screen.getByLabelText("Select Medicine 23 (SKU23)")).not.toBeChecked();
  });
  it("selects only the current page with its header checkbox and drops selections on branch changes", () => {
    const remove = vi.fn();
    const { rerender } = render(<ProductsCanvas {...props} onBulkDelete={remove} />);
    fireEvent.click(screen.getByLabelText("Select products on this page"));
    expect(screen.getByText("Delete selected (20)", { selector: "button" })).toBeEnabled();
    rerender(<ProductsCanvas {...props} branch="b" onBulkDelete={remove} />);
    expect(screen.getByText("Delete selected (0)", { selector: "button" })).toBeDisabled();
  });
  it("hides selection and bulk deletion when delete permission is absent", () => {
    render(<ProductsCanvas {...props} canDelete={false} onBulkDelete={vi.fn()} />);
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Delete selected/ })).not.toBeInTheDocument();
  });
});
describe("product deletion confirmation", () => {
  it("explains a failed review and lets the user retry without deleting anything", async () => {
    const confirm = vi.fn();
    const preview = vi
      .fn()
      .mockRejectedValueOnce(new Error("Review timed out"))
      .mockResolvedValueOnce({ deleted: 1, kept: 0 });
    render(
      <DeleteProductsDialog
        products={products.slice(0, 1)}
        busy={false}
        onConfirm={confirm}
        onCancel={vi.fn()}
        onPreview={preview}
      />,
    );
    await screen.findByText("Review timed out");
    expect(screen.getByRole("button", { name: "Remove 1 product" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Retry eligibility check" }));
    await screen.findByText("1 will be deleted; 0 will be archived; 0 outside this branch or access.");
    expect(screen.getByText(/Type DELETE in the confirmation field/)).toBeInTheDocument();
    expect(preview).toHaveBeenCalledTimes(2);
    expect(confirm).not.toHaveBeenCalled();
  });
  it("previews unused stock separately and requires confirmation again after changing scope", async () => {
    const confirm = vi.fn();
    const preview = vi.fn(async (remove: boolean) =>
      remove
        ? { deleted: 1, archived: 1, kept: 0, reasons: { history: 1, stock: 1 } }
        : { deleted: 0, archived: 2, kept: 0, reasons: { stock: 2 } },
    );
    render(
      <DeleteProductsDialog
        products={products.slice(0, 2)}
        busy={false}
        onConfirm={confirm}
        onCancel={vi.fn()}
        onPreview={preview}
      />,
    );
    await screen.findByText("0 will be deleted; 2 will be archived; 0 outside this branch or access.");
    const input = screen.getByLabelText("Type DELETE to confirm product deletion");
    const button = screen.getByRole("button", { name: "Remove 2 products" });
    fireEvent.change(input, { target: { value: "DELETE" } });
    expect(button).toBeEnabled();
    expect(screen.getByText(/remaining stock will be archived/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Review unused imported stock" }));
    await screen.findByText("1 will be deleted; 1 will be archived; 0 outside this branch or access.");
    expect(input).toHaveValue("");
    expect(button).toBeDisabled();
    fireEvent.change(input, { target: { value: " DELETE " } });
    await waitFor(() => expect(button).toBeEnabled());
    fireEvent.click(button);
    expect(confirm).toHaveBeenCalledWith(true);
    expect(preview.mock.calls.map(([remove]) => remove)).toEqual([false, true]);
  });
  it("lets a branch remove protected products by archiving them, and explains when nothing is left", async () => {
    const confirm = vi.fn();
    const dialog = (preview: () => Promise<{ deleted: number; archived: number; kept: number; reasons: Record<string, number> }>) => (
      <DeleteProductsDialog
        products={products.slice(0, 2)}
        busy={false}
        branchOwned
        onConfirm={confirm}
        onCancel={vi.fn()}
        onPreview={preview}
      />
    );
    render(dialog(async () => ({ deleted: 1, archived: 1, kept: 0, reasons: { history: 1 } })));
    await screen.findByText("1 will be deleted; 1 will be archived; 0 will not change.");
    fireEvent.change(screen.getByLabelText("Type DELETE to confirm product deletion"), {
      target: { value: "DELETE" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Remove 2 products" }));
    expect(confirm).toHaveBeenCalledWith(false);
    cleanup();
    render(dialog(async () => ({ deleted: 0, archived: 0, kept: 2, reasons: { already_archived: 2 } })));
    await screen.findByText(/already archived in this branch/);
    expect(screen.getByRole("button", { name: "Remove 2 products" })).toBeDisabled();
  });
  it("requires the exact confirmation text, explains catalogue scope, and supports cancellation", () => {
    const confirm = vi.fn(),
      cancel = vi.fn();
    render(
      <DeleteProductsDialog
        products={products.slice(0, 2)}
        busy={false}
        onConfirm={confirm}
        onCancel={cancel}
      />,
    );
    expect(screen.getByText(/Clean products are permanently deleted/)).toBeInTheDocument();
    const button = screen.getByRole("button", { name: "Remove 2 products" });
    expect(button).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Type DELETE to confirm product deletion"), {
      target: { value: "delete" },
    });
    expect(button).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Type DELETE to confirm product deletion"), {
      target: { value: "DELETE" },
    });
    fireEvent.click(button);
    expect(confirm).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(cancel).toHaveBeenCalledOnce();
  });
  it("blocks repeat deletion and cancellation while the request is running", () => {
    const confirm = vi.fn(),
      cancel = vi.fn();
    render(
      <DeleteProductsDialog products={[products[0]!]} busy onConfirm={confirm} onCancel={cancel} />,
    );
    expect(screen.getByRole("button", { name: "Deleting…" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(cancel).not.toHaveBeenCalled();
    expect(confirm).not.toHaveBeenCalled();
  });
});
