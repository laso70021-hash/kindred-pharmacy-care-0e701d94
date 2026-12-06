import { cloudhike } from "@/lib/cloudhike-browser-client";
import type {
  ShiftScheduleEntry,
  ShiftScheduleInput,
  ShiftScheduleTeamRow,
} from "./shift-schedule";

type DbResponse<T = unknown> = { data: T; error: { message: string } | null };
const db = cloudhike as unknown as {
  rpc: (fn: string, args: Record<string, unknown>) => Promise<DbResponse<unknown>>;
};
const ok = <T>(response: DbResponse<unknown>): T => {
  if (response.error) throw new Error(response.error.message);
  return response.data as T;
};

export const ShiftScheduleService = {
  async remove(
    scheduleId: string,
    occurrenceId: string | null,
    expectedRevision: number,
    reason: string,
  ) {
    return ok(
      await db.rpc("delete_shift_schedule_entry", {
        _schedule: scheduleId,
        _occurrence: occurrenceId,
        _expected_revision: expectedRevision,
        _reason: reason,
      }),
    );
  },
  async serverTime(): Promise<string> {
    return ok<string>(await db.rpc("shift_schedule_server_time", {}));
  },
  async list(
    pharmacyId: string,
    from: string,
    to: string,
    branchId: string | null,
    employeeId: string | null,
  ): Promise<ShiftScheduleEntry[]> {
    return (
      ok<ShiftScheduleEntry[]>(
        await db.rpc("list_shift_schedule", {
          _pharmacy: pharmacyId,
          _from: from,
          _to: to,
          _branch: branchId,
          _employee: employeeId,
        }),
      ) ?? []
    );
  },
  async team(pharmacyId: string, branchId: string | null): Promise<ShiftScheduleTeamRow[]> {
    return (
      ok<ShiftScheduleTeamRow[]>(
        await db.rpc("shift_schedule_team", {
          _pharmacy: pharmacyId,
          _branch: branchId,
        }),
      ) ?? []
    );
  },
  async save(input: ShiftScheduleInput, expectedRevision: number | null, idempotencyKey: string) {
    const rows = ok<
      { schedule_id: string; revision: number; occurrence_count: number; server_time: string }[]
    >(
      await db.rpc("save_shift_schedule", {
        _input: input,
        _expected_revision: expectedRevision,
        _idempotency_key: idempotencyKey,
      }),
    );
    const row = rows?.[0];
    if (!row) throw new Error("The database did not return the saved schedule");
    return row;
  },
  async cancelOccurrence(
    occurrenceId: string,
    expectedRevision: number,
    reason: string,
    idempotencyKey: string,
  ) {
    return ok(
      await db.rpc("cancel_shift_occurrence", {
        _occurrence: occurrenceId,
        _expected_revision: expectedRevision,
        _reason: reason,
        _idempotency_key: idempotencyKey,
      }),
    );
  },
  async cancelSchedule(
    scheduleId: string,
    expectedRevision: number,
    reason: string,
    idempotencyKey: string,
  ) {
    return ok(
      await db.rpc("cancel_shift_schedule", {
        _schedule: scheduleId,
        _expected_revision: expectedRevision,
        _reason: reason,
        _idempotency_key: idempotencyKey,
      }),
    );
  },
};
