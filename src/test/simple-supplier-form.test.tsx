import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { EntryForm } from "@/components/workspace/EntryForm";
import type { EntryRow } from "@/lib/entry-model";

afterEach(cleanup);
function setup(initial?: EntryRow, existing: EntryRow[] = []) {
  const save = vi.fn(async (_row: EntryRow) => {}),
    close = vi.fn();
  render(
    <EntryForm
      module="suppliers"
      initial={initial}
      existing={existing}
      references={{}}
      onSave={save}
      onClose={close}
    />,
  );
  return { save, close };
}
it("saves a basic supplier without requiring optional contact fields", async () => {
  const { save, close } = setup();
  expect(screen.queryByRole("textbox", { name: "Contact person" })).not.toBeInTheDocument();
  fireEvent.change(screen.getByRole("textbox", { name: "Company name" }), {
    target: { value: "Sample supplier" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save supplier" }));
  await waitFor(() => expect(close).toHaveBeenCalledOnce());
  expect(save).toHaveBeenCalledWith(
    expect.objectContaining({
      name: "Sample supplier",
      phone: "",
      email: "",
      tax_id: "",
      is_active: "true",
    }),
  );
});
it("preserves hidden contact details, status and record identity when editing basic details", async () => {
  const initial = {
    id: "supplier-id",
    name: "Existing supplier",
    contact_name: "Existing contact",
    phone: "0712345678",
    email: "supplier@example.invalid",
    address: "Old address",
    tax_id: "TIN-123",
    is_active: "false",
  };
  const { save } = setup(initial, [initial]);
  fireEvent.change(screen.getByRole("textbox", { name: "Address" }), {
    target: { value: "New address" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save supplier" }));
  await waitFor(() => expect(save).toHaveBeenCalledWith({ ...initial, address: "New address" }));
});
it("keeps optional edits when collapsed and prevents duplicate supplier names", async () => {
  const { save } = setup(undefined, [{ id: "other", name: "Existing supplier" }]);
  fireEvent.click(screen.getByRole("button", { name: "More options" }));
  fireEvent.change(screen.getByRole("textbox", { name: "Contact person" }), {
    target: { value: "New contact" },
  });
  fireEvent.click(screen.getByRole("checkbox", { name: "Active supplier" }));
  fireEvent.click(screen.getByRole("button", { name: "More options" }));
  fireEvent.change(screen.getByRole("textbox", { name: "Company name" }), {
    target: { value: "existing supplier" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save supplier" }));
  await screen.findByRole("alert");
  expect(save).not.toHaveBeenCalled();
  fireEvent.change(screen.getByRole("textbox", { name: "Company name" }), {
    target: { value: "Different supplier" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save supplier" }));
  await waitFor(() =>
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({ contact_name: "New contact", is_active: "false" }),
    ),
  );
});
