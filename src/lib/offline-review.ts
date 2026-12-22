import type { OfflineOperation } from "./offline-store";

/** An access, shift or transport failure is never permission to edit a sale. */
export function canCorrectOperation(operation: OfflineOperation) {
  if (operation.status !== "review" || !operation.rejectionCode) return false;
  if (operation.kind !== "sale")
    return ["P0001", "PST01", "23514", "22P02"].includes(operation.rejectionCode);
  return (
    operation.rejectionCode === "PST01" ||
    (operation.rejectionCode === "P0001" &&
      /price (or product )?changed|invalid sale quantity|insufficient stock|invalid discount/i.test(
        operation.error ?? "",
      ))
  );
}

export const shiftTimeMessage = "tell manager to extend time";
export const shiftTimeExceeded = (message?: string) =>
  /maximum shift duration reached|tell manager to extend time/i.test(message ?? "");

export function saleSyncMessage(operation: OfflineOperation) {
  const message = operation.error ?? "";
  if (shiftTimeExceeded(message)) return shiftTimeMessage;
  if (/previous-day shift|start your assigned shift|active assigned shift required/i.test(message))
    return "The original shift is unavailable for sales. Ask a manager to check this shift before retrying.";
  if (/identity mismatch/i.test(message))
    return "This receipt ID already exists with different details. Ask a manager to verify the original record.";
  if (
    /session|sign[- ]?in|csrf/i.test(message) ||
    /SESSION|CSRF/.test(operation.rejectionCode ?? "")
  )
    return "Sign back into the original account on this device, then retry this receipt.";
  if (operation.rejectionCode === "NATIVE_CONNECTION_FAILED")
    return "The server did not confirm this receipt. Reconnect and retry.";
  return message;
}
