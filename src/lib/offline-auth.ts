import type { User } from "@/lib/cloudhike-client.types";
import type { UserProfile } from "./pharmacy-types";
import { readOfflineCache, writeOfflineCache, removeOfflineCache } from "./offline-store";
export interface OfflineIdentity {
  user: User;
  profile: UserProfile;
  isSuperAdmin: boolean;
  verifiedAt: number;
}
export async function readOfflineIdentity() {
  const identity = await readOfflineCache<OfflineIdentity>("identity");
  return identity && Date.now() - identity.verifiedAt < 30 * 86400000 ? identity : null;
}
export async function saveOfflineIdentity(user: User, profile: UserProfile, isSuperAdmin: boolean) {
  // Credentials stay in HTTP-only CloudHike application cookies, never IndexedDB.
  const safeUser = {
    id: user.id,
    aud: user.aud,
    email: user.email,
    created_at: user.created_at,
    app_metadata: {},
    user_metadata: { full_name: profile.full_name },
  } as User;
  await writeOfflineCache("identity", {
    user: safeUser,
    profile,
    isSuperAdmin,
    verifiedAt: Date.now(),
  } satisfies OfflineIdentity);
}
export async function clearOfflineIdentity(userId?: string) {
  await removeOfflineCache("identity");
  if (userId) {
    await removeOfflineCache(`queries:${userId}`);
    await removeOfflineCache(`admin-expenses:${userId}`);
  }
  // Unsynced transactions are retained under their original user ID, never reassigned.
}
