import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { EntryForm } from "@/components/workspace/EntryForm";
import { blankEntry } from "@/lib/entry-model";
afterEach(cleanup);
it("shows the assigned manager and saves its ID rather than a placeholder or display name", async () => {
  const save = vi.fn(async () => {});
  const initial = {
    ...blankEntry("branches"),
    id: "branch",
    name: "Warehouse",
    code: "MAIN",
    manager_id: "manager-user",
  };
  render(
    <EntryForm
      module="branches"
      initial={initial}
      references={{ manager_id: [{ value: "manager-user", label: "Assigned manager" }] }}
      onClose={vi.fn()}
      onSave={save}
    />,
  );
  expect(screen.getByLabelText("Branch manager")).toHaveValue("manager-user");
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(save).toHaveBeenCalledWith(initial));
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});
