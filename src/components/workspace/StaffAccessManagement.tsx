import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AccessService } from "@/lib/access-service";
import { hasPermission, type AccessProfile } from "@/lib/access";
import type { Workspace, WsBranch, WsStaff } from "@/lib/pharmacy-types";
import { Modal, Field, cardCls, inputCls, primaryBtn, ghostBtn, errorText } from "./ws-ui";

const words = (s: string) => s.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
const permissionLabel = (code: string) => {
  const [group, action] = code.split(".");
  const labels: Record<string, string> = {
    "prices.buying": "View buying prices",
    "prices.selling": "View selling prices",
    "dashboard.organization": "View organization statistics",
    "inventory.organization": "View organization inventory",
    "staff.roles": "Assign roles and branches",
    "staff.permissions": "Manage permission profiles",
    "branches.all": "View all branches",
    "sales.pos": "Access point of sale",
    "sales.create": "Create sales / wholesale orders",
    "sales.payments": "Record or confirm customer payments",
    "procurement.manage": "Manage purchase / customer orders",
    "procurement.receive": "Receive purchased goods into inventory",
    "ai.use": "Use specialized AI tools (basic Covlo is included)",
  };
  return labels[code] ?? `${words(action ?? "view")} ${words(group ?? "access")}`;
};
function PermissionChoices({
  codes,
  value,
  onChange,
}: {
  codes: string[];
  value: string[];
  onChange: (value: string[]) => void;
}) {
  return (
    <div className="grid sm:grid-cols-2 gap-3">
      {codes.map((code) => (
        <label key={code} className="flex gap-2 items-start text-sm text-slate-700">
          <input
            type="checkbox"
            className="mt-1"
            checked={value.includes(code)}
            onChange={(e) =>
              onChange(e.target.checked ? [...value, code] : value.filter((c) => c !== code))
            }
          />
          {permissionLabel(code)}
        </label>
      ))}
    </div>
  );
}

export function StaffAccessManagement({
  ws,
  staff,
  branches,
  details,
  onChanged,
}: {
  ws: Workspace;
  staff: WsStaff[];
  branches: WsBranch[];
  details: Record<string, unknown>[];
  onChanged: () => void;
}) {
  const qc = useQueryClient();
  const key = ["staff-access", ws.id, ws.access?.revision];
  const { data: profiles = [], error } = useQuery({
    queryKey: [...key, "profiles"],
    queryFn: () => AccessService.profiles(ws.id),
  });
  const { data: codes = [] } = useQuery({
    queryKey: ["permission-codes"],
    queryFn: async () =>
      (await AccessService.permissionCodes()).filter(
        (p) =>
          ws.business_type !== "supplier" ||
          !p.startsWith("prescriptions."),
      ),
  });
  const canEdit = hasPermission(ws, "staff.permissions", null, true);
  const canAssign = hasPermission(ws, "staff.roles", null, true);
  const { data: history = [] } = useQuery({
    queryKey: [...key, "history"],
    queryFn: () => AccessService.history(ws.id),
    enabled: hasPermission(ws, "staff.history", null),
  });
  const [profile, setProfile] = useState<{
    id: string | null;
    name: string;
    permissions: string[];
  } | null>(null);
  const [member, setMember] = useState<WsStaff | null>(null);
  const [busy, setBusy] = useState(false);
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["staff-access", ws.id] });
    void qc.invalidateQueries({ queryKey: ["workspaces"] });
    onChanged();
  };
  const saveProfile = async () => {
    if (!profile) return;
    setBusy(true);
    try {
      await AccessService.saveProfile(ws.id, profile.name, profile.permissions, profile.id);
      setProfile(null);
      refresh();
      toast.success("Access profile saved");
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <section className={`${cardCls} p-5 space-y-4`}>
        <div className="flex flex-wrap justify-between gap-3">
          <div>
            <h3 className="font-black text-slate-900">Staff Access Management</h3>
            <p className="text-xs text-slate-500 mt-1">
              Choose each person's permissions and branches. Database access changes immediately.
            </p>
            {ws.business_type==='supplier'&&<p className="text-xs text-slate-500 mt-2">Assign levels by capability: POS checkout, create wholesale orders, confirm payments, receive stock, and manage staff are separate permissions. Confirming incoming payments also requires business-wide finance review. Delegated managers cannot grant access they do not hold.</p>}
          </div>
          {canEdit && (
            <button
              className={primaryBtn}
              onClick={() => setProfile({ id: null, name: "", permissions: [] })}
            >
              Create custom role
            </button>
          )}
        </div>
        {error && (
          <p role="alert" className="text-sm text-rose-700">
            {errorText(error)}
          </p>
        )}
        {canAssign && (
          <div className="flex flex-wrap gap-2">
            {staff.map((s) => (
              <button key={s.membership_id} className={ghostBtn} onClick={() => setMember(s)}>
                Manage access: {s.full_name}
              </button>
            ))}
          </div>
        )}
        <div className="divide-y divide-slate-100">
          {profiles.map((p) => (
            <div key={p.id} className="py-3 flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-slate-900">{p.name}</p>
                <p className="text-xs text-slate-500">{p.permissions.length} permissions</p>
              </div>
              {canEdit && (
                <button
                  className={ghostBtn}
                  onClick={() => setProfile({ id: p.id, name: p.name, permissions: p.permissions })}
                >
                  Edit permissions
                </button>
              )}
            </div>
          ))}
        </div>
      </section>
      {!!history.length && (
        <section className={`${cardCls} p-5`}>
          <h3 className="font-black mb-3">Access history</h3>
          <ul className="divide-y divide-slate-100 text-xs">
            {history.slice(0, 30).map((h) => (
              <li key={h.id} className="py-2">
                <p className="font-semibold">
                  {words(h.action)} · {new Date(h.created_at).toLocaleString()}
                </p>
                <details className="mt-1 text-slate-500">
                  <summary>Review change</summary>
                  <pre className="whitespace-pre-wrap break-words mt-2">
                    {JSON.stringify(h.details, null, 2)}
                  </pre>
                </details>
              </li>
            ))}
          </ul>
        </section>
      )}
      {profile && (
        <Modal
          title={profile.id ? "Edit permission profile" : "Create custom role"}
          onClose={() => !busy && setProfile(null)}
          wide
        >
          <div className="space-y-4">
            <Field label="Role name">
              <input
                className={inputCls}
                maxLength={80}
                value={profile.name}
                onChange={(e) => setProfile({ ...profile, name: e.target.value })}
              />
            </Field>
            <div className="max-h-[50vh] overflow-y-auto pr-2">
              <PermissionChoices
                codes={codes}
                value={profile.permissions}
                onChange={(permissions) => setProfile({ ...profile, permissions })}
              />
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
              <button className={ghostBtn} disabled={busy} onClick={() => setProfile(null)}>
                Cancel
              </button>
              <button
                className={primaryBtn}
                disabled={busy || !profile.name.trim()}
                onClick={() => void saveProfile()}
              >
                Save permissions
              </button>
            </div>
          </div>
        </Modal>
      )}
      {member && (
        <StaffAccessEditor
          key={member.membership_id}
          ws={ws}
          member={member}
          record={details.find((d) => d["id"] === member.membership_id)}
          profiles={profiles}
          branches={branches}
          codes={codes}
          onClose={() => setMember(null)}
          onSaved={() => {
            setMember(null);
            refresh();
          }}
        />
      )}
    </>
  );
}

function StaffAccessEditor({
  ws,
  member,
  record,
  profiles,
  branches,
  codes,
  onClose,
  onSaved,
}: {
  ws: Workspace;
  member: WsStaff;
  record: Record<string, unknown> | undefined;
  profiles: AccessProfile[];
  branches: WsBranch[];
  codes: string[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [profileId, setProfileId] = useState(
    String(record?.["access_role_id"] ?? profiles.find((p) => p.code === member.role)?.id ?? ""),
  );
  const [assigned, setAssigned] = useState<string[]>(
    member.branch_ids ?? (member.branch_id ? [member.branch_id] : []),
  );
  const [all, setAll] = useState(assigned.length === 0);
  const [organization, setOrganization] = useState(record?.["organization_access"] === true);
  const [active, setActive] = useState(member.is_active);
  const [overrides, setOverrides] = useState<Record<string, string[]>>(
    (record?.["branch_permissions"] ?? {}) as Record<string, string[]>,
  );
  const [overrideBranch, setOverrideBranch] = useState("");
  const [busy, setBusy] = useState(false);
  const current = profiles.find((p) => p.id === profileId);
  const save = async () => {
    setBusy(true);
    try {
      await AccessService.saveStaff(
        ws.id,
        member.membership_id,
        profileId,
        all ? [] : assigned,
        organization,
        overrides,
        active,
      );
      toast.success("Staff access updated");
      onSaved();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const owner = hasPermission(ws, "staff.permissions", null, true);
  return (
    <Modal title={`Access for ${member.full_name}`} onClose={() => !busy && onClose()} wide>
      <div className="space-y-4">
        <div className="max-h-[60vh] overflow-y-auto pr-2 space-y-4">
          <Field label="Permission profile">
            <select
              className={inputCls}
              value={profileId}
              onChange={(e) => setProfileId(e.target.value)}
            >
              <option value="">Select role</option>
              {profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </Field>
          <fieldset className="space-y-2">
            <legend className="font-semibold text-sm mb-2">Assigned branches</legend>
            <label className="flex gap-2 text-sm">
              <input
                type="checkbox"
                checked={all}
                disabled={!owner}
                onChange={(e) => {
                  setAll(e.target.checked);
                  setOverrides({});
                }}
              />
              All business branches
            </label>
            {!all &&
              branches.map((b) => (
                <label key={b.id} className="flex gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={assigned.includes(b.id)}
                    onChange={(e) => {
                      setAssigned(
                        e.target.checked
                          ? [...assigned, b.id]
                          : assigned.filter((id) => id !== b.id),
                      );
                      setOverrides((old) =>
                        Object.fromEntries(
                          Object.entries(old).filter(([id]) => id !== b.id || e.target.checked),
                        ),
                      );
                    }}
                  />
                  {b.name}
                </label>
              ))}
          </fieldset>
          <label className="flex gap-2 text-sm">
            <input
              type="checkbox"
              checked={organization}
              disabled={!owner || !all}
              onChange={(e) => setOrganization(e.target.checked)}
            />
            Organization-level access (requires all branches and matching profile permissions)
          </label>
          <label className="flex gap-2 text-sm">
            <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
            Access active
          </label>
          {owner && (
            <div className="space-y-3">
              <Field label="Branch-specific permissions">
                <select
                  className={inputCls}
                  value={overrideBranch}
                  onChange={(e) => setOverrideBranch(e.target.value)}
                >
                  <option value="">Choose a branch to customize</option>
                  {branches
                    .filter((b) => all || assigned.includes(b.id))
                    .map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                </select>
              </Field>
              {overrideBranch && (
                <>
                  <label className="flex gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={!!overrides[overrideBranch]}
                      onChange={(e) =>
                        setOverrides((old) => {
                          const next = { ...old };
                          if (e.target.checked)
                            next[overrideBranch] = [...(current?.permissions ?? [])];
                          else delete next[overrideBranch];
                          return next;
                        })
                      }
                    />
                    Customize permissions for this branch
                  </label>
                  {overrides[overrideBranch] && (
                    <PermissionChoices
                      codes={codes}
                      value={overrides[overrideBranch] ?? []}
                      onChange={(next) =>
                        setOverrides((old) => ({ ...old, [overrideBranch]: next }))
                      }
                    />
                  )}
                </>
              )}
            </div>
          )}
        </div>
        <div className="border-t border-slate-100 pt-3 flex justify-end gap-2">
          <button className={ghostBtn} disabled={busy} onClick={onClose}>
            Cancel
          </button>
          <button
            className={primaryBtn}
            disabled={busy || !profileId || (!all && !assigned.length)}
            onClick={() => void save()}
          >
            Save access
          </button>
        </div>
      </div>
    </Modal>
  );
}
