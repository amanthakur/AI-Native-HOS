import { toast } from "neev";
import type { AppUser, AuditEntry, Collections, CollectionName, PlatformSettings, Settings } from "@/types";
import { labelOf, type Permission } from "@/lib/permissions/permissions";
import { needed, type Operation } from "@/lib/permissions/rules";
import { visible } from "@/lib/permissions/scope";
import { openDemo, useDb } from "@/store/db";
import { getSession, restoreSession } from "@/store/session";
import { toISO } from "@/lib/utils/dates";
import { mockTransport } from "./mock";
import { COLLECTIONS, restTransport } from "./rest";

// The only way records change. `api` acts for the signed-in person: it checks their permission and that
// the record is theirs to change. `system` acts for the product itself, such as the AI Receptionist or the audit log.
// Setting NEXT_PUBLIC_API_MODE=rest swaps the backend, not the pages.

export const isMock = process.env.NEXT_PUBLIC_API_MODE !== "rest";
const transport = isMock ? mockTransport : restTransport;

export class ForbiddenError extends Error {}

type Input<T> = Omit<T, "id" | "hospitalId"> & { hospitalId?: string };
type Client<T> = {
  /** `hospitalId` defaults to the hospital of the signed-in person. */
  create(input: Input<T>, hospitalId?: string): Promise<T>;
  /** Shows the change at once, and puts the old record back if the server refuses it. */
  update(id: string, patch: Partial<T>): Promise<void>;
  remove(id: string): Promise<void>;
};

const read = <K extends CollectionName>(name: K) => useDb.getState()[name] as Collections[K][];
const write = <K extends CollectionName>(name: K, list: Collections[K][]) => useDb.setState({ [name]: list });
const PLATFORM_LISTS = new Set<CollectionName>(["users", "tenants", "auditLog", "platformIntegrations"]);
/** Changes to these go in the audit log. Entries name record IDs, never patients. */
const AUDITED: Partial<Record<CollectionName, AuditEntry["kind"]>> = { users: "Users", roles: "Users", tenants: "Hospitals", branches: "Settings", refunds: "Finance", platformIntegrations: "Settings", integrations: "Settings" };

function refuse(permission: Permission): never {
  toast.error("Access denied", { description: `You need the permission “${labelOf(permission)}”. Ask your administrator.` });
  void audit("Refused a change", permission, "Access");
  throw new ForbiddenError("You do not have permission to do this.");
}

function check<K extends CollectionName>(name: K, op: Operation, id?: string, patch?: Partial<Collections[K]>) {
  const session = getSession();
  const need = needed(name, op, patch);
  if (!session || !need.some(session.can)) refuse(need[0]);
  // Support staff can ask and stop. Only the hospital can say yes.
  if (name === "supportGrants" && op === "update" && session.base === "super_admin" && (patch as { status?: string }).status !== "Ended") refuse("settings.manage");
  if (name === "users") checkUser(patch as Partial<AppUser>, id);
  // A doctor changes their own hours, nobody else's.
  if (name === "doctors" && session.base === "doctor" && id !== session.user.doctorId) refuse(need[0]);
  if (!id) return;
  // Support grants belong to a hospital but start on the platform.
  const own = name === "supportGrants" && session.base === "super_admin" ? read(name) : visible(name, read(name), session, useDb.getState());
  if (!own.some((x) => x.id === id)) refuse(need[0]);
}

/** Nobody can give a role they may not assign, a platform role, or a hospital that is not theirs. */
function checkUser(patch: Partial<AppUser> = {}, id?: string) {
  const session = getSession()!;
  if (session.base === "super_admin") return;
  const before = read("users").find((u) => u.id === id);
  if (("roleId" in patch || "customRoleId" in patch || "extraPermissions" in patch) && !session.can("users.assign_roles")) refuse("users.assign_roles");
  if (patch.roleId === "super_admin" || before?.roleId === "super_admin") refuse("platform.manage_users");
  if (patch.hospitalIds?.some((h) => !session.user.hospitalIds.includes(h) && !before?.hospitalIds.includes(h))) refuse("platform.manage_users");
}

function client<K extends CollectionName>(name: K, guarded: boolean): Client<Collections[K]> {
  return {
    async create(input, hospitalId = getSession()?.hospitalId ?? "") {
      if (guarded) check(name, "create", undefined, input as unknown as Partial<Collections[K]>);
      const body = (PLATFORM_LISTS.has(name) ? input : { ...input, hospitalId }) as Omit<Collections[K], "id">;
      const saved = await transport.create(name, body);
      write(name, [saved, ...read(name)]);
      if (guarded && AUDITED[name]) void audit("Added", saved.id, AUDITED[name]);
      return saved;
    },
    async update(id, patch) {
      if (guarded) check(name, "update", id, patch);
      const before = read(name).find((x) => x.id === id);
      if (!before) return;
      write(name, read(name).map((x) => (x.id === id ? { ...x, ...patch } : x)));
      if (guarded && AUDITED[name]) void audit(`Changed ${Object.keys(patch).join(", ")}`, id, AUDITED[name]);
      try {
        await transport.update(name, id, patch);
      } catch (error) {
        write(name, read(name).map((x) => (x.id === id ? before : x)));
        throw error;
      }
    },
    async remove(id) {
      if (guarded) check(name, "remove", id);
      const before = read(name);
      write(name, before.filter((x) => x.id !== id));
      if (guarded && AUDITED[name]) void audit("Removed", id, AUDITED[name]);
      try {
        await transport.remove(name, id);
      } catch (error) {
        write(name, before);
        throw error;
      }
    },
  };
}
type Clients = { [K in CollectionName]: Client<Collections[K]> };
const clients = (guarded: boolean) => Object.fromEntries(COLLECTIONS.map((c) => [c, client(c, guarded)])) as Clients;

export const api = clients(true);
export const system = clients(false);

/** Writes to the audit log. Never pass a patient's name or anything they wrote. */
export async function audit(action: string, target: string, kind: AuditEntry["kind"], who?: { name: string; role: string; hospitalId?: string }) {
  const session = getSession();
  await system.auditLog.create({ at: new Date().toISOString(), actor: who?.name ?? session?.user.name ?? "Unknown", role: who?.role ?? session?.roleName ?? "Not signed in", action, target, kind, hospitalId: (who ? who.hospitalId : session?.hospitalId) || undefined });
  const log = read("auditLog");
  if (log.length > 300) write("auditLog", log.slice(0, 300));
}

export async function saveSettings<K extends keyof Settings>(section: K, value: Settings[K]) {
  const session = getSession();
  if (!session?.can("settings.manage")) refuse("settings.manage");
  const all = useDb.getState().settings;
  const settings = { ...all[session.hospitalId], [section]: value };
  await transport.saveSettings(settings);
  useDb.setState({ settings: { ...useDb.getState().settings, [session.hospitalId]: settings } });
  void audit("Changed settings", section, "Settings");
}

export async function savePlatformSettings(value: PlatformSettings) {
  if (!getSession()?.can("platform.manage_system")) refuse("platform.manage_system");
  useDb.setState({ platformSettings: value });
  void audit("Changed settings", "platform", "Settings");
}

/** Fills the store when the app opens. */
export async function loadAll() {
  if (isMock) {
    await openDemo();
    return restoreSession();
  }
  const data = await transport.load();
  useDb.setState({ ...data, seededOn: toISO(new Date()), ready: true });
  restoreSession();
}
