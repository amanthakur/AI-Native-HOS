import { create } from "zustand";
import { useDb } from "./db";
import { roleOf, type Area, type BaseRole, type RecordScope } from "@/lib/permissions/roles";
import { grantable, type Permission } from "@/lib/permissions/permissions";
import type { AppUser } from "@/types";

// Who is signed in, and where. This is demo sign-in. It shapes what people see. It protects nothing:
// a real product must check every request on the server (see docs/SECURITY.md).

type Saved = { userId: string; hospitalId: string; at: number };
type SessionState = {
  /** False until the browser's saved session has been read. */
  checked: boolean;
  userId: string | null;
  hospitalId: string;
  /** "all" means every branch this person is assigned to. */
  branchId: string;
  setBranch: (id: string) => void;
};
const KEY = "hospital-os-session";

export const useSessionStore = create<SessionState>()((set) => ({ checked: false, userId: null, hospitalId: "", branchId: "all", setBranch: (branchId) => { set({ branchId }); save({ branchId }); } }));

function save(patch: Partial<Saved & { branchId: string }>) {
  for (const box of [localStorage, sessionStorage]) {
    const old = read(box);
    if (old) box.setItem(KEY, JSON.stringify({ ...old, ...patch }));
  }
}
function read(box: Storage): (Saved & { branchId?: string }) | null {
  try {
    return JSON.parse(box.getItem(KEY) ?? "null");
  } catch {
    return null;
  }
}

/** Reads the saved session once the records are loaded. Ends it when the time in System Settings has passed. */
export function restoreSession() {
  let found: (Saved & { branchId?: string }) | null = null;
  try {
    const kept = read(localStorage);
    const { sessionMinutes } = useDb.getState().platformSettings;
    found = read(sessionStorage) ?? (kept && Date.now() - kept.at < sessionMinutes * 60_000 ? kept : null);
  } catch {
    /* storage is blocked */
  }
  useSessionStore.setState(found && userOf(found.userId)?.status === "Active" ? { checked: true, userId: found.userId, hospitalId: found.hospitalId, branchId: found.branchId ?? "all" } : { checked: true, userId: null });
}

/** "Remember me" keeps the session after the browser closes. Otherwise it ends with the tab. */
export function startSession(user: AppUser, hospitalId: string, branchId: string, remember: boolean) {
  endSession();
  try {
    (remember ? localStorage : sessionStorage).setItem(KEY, JSON.stringify({ userId: user.id, hospitalId, branchId, at: Date.now() }));
  } catch {
    /* storage is blocked: the session lasts until the page is closed */
  }
  useSessionStore.setState({ checked: true, userId: user.id, hospitalId, branchId });
}
export function switchPlace(hospitalId: string, branchId: string) {
  useSessionStore.setState({ hospitalId, branchId });
  save({ hospitalId, branchId });
}
export function endSession() {
  try {
    localStorage.removeItem(KEY);
    sessionStorage.removeItem(KEY);
  } catch {
    /* storage is blocked */
  }
  useSessionStore.setState({ checked: true, userId: null, hospitalId: "", branchId: "all" });
}

const userOf = (id: string | null) => useDb.getState().users?.find((u) => u.id === id);

export type Session = {
  user: AppUser;
  base: BaseRole;
  roleName: string;
  area: Area;
  home: string;
  scope: RecordScope;
  hospitalId: string;
  /** Branches this person works at, in the chosen hospital. */
  branchIds: string[];
  /** The one chosen in the top bar, or "all". */
  branchId: string;
  can: (p: Permission) => boolean;
};

/** Works out what a user may do. Pure, so tests can ask for any role. */
export function buildSession(user: AppUser, hospitalId: string, branchId: string, db: Pick<ReturnType<typeof useDb.getState>, "roles" | "branches">): Session {
  const role = roleOf(user.roleId);
  const custom = db.roles.find((r) => r.id === user.customRoleId && r.hospitalId === hospitalId);
  // Whatever is saved on a custom role or a user, a hospital can never hand out platform permissions.
  const held = new Set<Permission>([...(custom ? grantable(custom.permissions) : role.permissions), ...(user.roleId === "super_admin" || user.roleId === "patient" ? [] : grantable(user.extraPermissions))]);
  const inHospital = db.branches.filter((b) => b.hospitalId === hospitalId).map((b) => b.id);
  const branchIds = user.branchIds.filter((b) => inHospital.includes(b));
  return {
    user, hospitalId, branchIds, base: user.roleId, roleName: custom?.name ?? role.name, area: role.area, home: role.home, scope: role.scope,
    branchId: branchIds.includes(branchId) ? branchId : "all", can: (p) => held.has(p),
  };
}

export function getSession(): Session | null {
  const { userId, hospitalId, branchId } = useSessionStore.getState();
  const user = userOf(userId);
  return user && user.status === "Active" ? buildSession(user, hospitalId, branchId, useDb.getState()) : null;
}
/** The signed-in person's name, for records they make. */
export const myName = () => getSession()?.user.name ?? "Hospital OS";
