import { cloudhike as client } from "@/lib/cloudhike-browser-client";
import type { AccessProfile } from "./access";
import { notifyRoleChange } from './role-refresh';
import type { CloudHikeClient } from "@/lib/cloudhike-client.types";
const db = client as unknown as CloudHikeClient;
const check = (error: { message: string } | null) => {
  if (error) throw new Error(error.message);
};
export const AccessService = {
  async suspend(pharmacyId: string, membershipId: string, suspended: boolean) {
    const { error } = await db.rpc("suspend_staff_access", {
      _pharmacy: pharmacyId,
      _membership: membershipId,
      _suspended: suspended,
    });
    check(error);
    notifyRoleChange();
  },
  async profiles(pharmacyId: string): Promise<AccessProfile[]> {
    const { data, error } = await db
      .from("pharmacy_access_roles")
      .select("*")
      .eq("pharmacy_id", pharmacyId)
      .order("name");
    check(error);
    return data ?? [];
  },
  async permissionCodes(): Promise<string[]> {
    const { data, error } = await db.rpc("business_permission_codes");
    check(error);
    return data ?? [];
  },
  async saveProfile(pharmacyId: string, name: string, permissions: string[], id: string | null) {
    const { data, error } = await db.rpc("save_access_profile", {
      _pharmacy: pharmacyId,
      _name: name,
      _permissions: permissions,
      _id: id,
    });
    check(error);
    notifyRoleChange();
    return data as string;
  },
  async saveStaff(
    pharmacyId: string,
    membershipId: string,
    profile: string,
    branches: string[],
    organization: boolean,
    overrides: Record<string, string[]>,
    active: boolean,
  ) {
    const { error } = await db.rpc("set_staff_access", {
      _pharmacy: pharmacyId,
      _membership: membershipId,
      _profile: profile,
      _branches: branches,
      _organization: organization,
      _overrides: overrides,
      _active: active,
    });
    check(error);
    notifyRoleChange();
  },
  async history(pharmacyId: string): Promise<
    {
      id: string;
      action: string;
      entity: string;
      entity_id: string;
      details: unknown;
      created_at: string;
    }[]
  > {
    const { data, error } = await db.rpc("staff_access_history", { _pharmacy: pharmacyId });
    check(error);
    return data ?? [];
  },
};
