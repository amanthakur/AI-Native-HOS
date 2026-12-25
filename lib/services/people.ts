import type { AppUser, Branch, PlanName, SupportGrant, Tenant } from "@/types";
import { api, audit, system } from "@/lib/api";
import { PLANS } from "@/lib/mock-data/platform";
import { seedAgents } from "@/lib/mock-data/ai";
import { integrations as starters, settings } from "@/lib/mock-data/hospital";
import { addDays, today } from "@/lib/utils/dates";
import { useDb } from "@/store/db";
import { getSession } from "@/store/session";

/** Adds a branch, and lets the person who added it work there. */
export async function addBranch(values: Omit<Branch, "id">) {
  const saved = await api.branches.create(values);
  const me = getSession()?.user;
  if (me) await system.users.update(me.id, { branchIds: [...me.branchIds, saved.id] });
  return saved;
}

export type UserInput = Omit<AppUser, "id" | "logins" | "status" | "mustReset">;
const taken = (email: string, id?: string) => useDb.getState().users.some((u) => u.email.toLowerCase() === email.toLowerCase() && u.id !== id);

export async function saveUser(input: UserInput, user?: AppUser, invite = true) {
  if (taken(input.email, user?.id)) throw new Error("Another account already uses that email.");
  if (user) {
    // Send only what changed, so someone who may edit but not assign roles can still fix a phone number.
    const changed = Object.fromEntries(Object.entries(input).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(user[k as keyof UserInput])));
    return api.users.update(user.id, changed);
  }
  await api.users.create({ ...input, logins: [], status: invite ? "Invited" : "Active" });
}

/** What people may change about themselves. Role, email and branches stay with an administrator, so nothing else is copied. */
export async function saveOwnAccount(patch: Partial<Pick<AppUser, "callMe" | "phone" | "photo">>) {
  const me = getSession()?.user;
  if (!me) return;
  const allowed = Object.fromEntries((["callMe", "phone", "photo"] as const).filter((k) => k in patch).map((k) => [k, patch[k] || undefined]));
  await system.users.update(me.id, allowed);
  void audit("Changed own profile", Object.keys(allowed).join(", "), "Users");
}

/** Signs a new hospital up: its own settings, one branch, and an owner who gets an invitation. */
export async function onboardHospital(v: { name: string; city: string; kind: Tenant["kind"]; plan: PlanName; contact: string; email: string; phone: string }) {
  if (taken(v.email)) throw new Error("Another account already uses that email.");
  const saved = await api.tenants.create({ name: v.name, city: v.city, kind: v.kind, plan: v.plan, contact: v.contact, email: v.email, status: "Onboarding", stage: "Applied", mrr: 0, branches: 1, users: 1, joinedOn: today(), renewsOn: addDays(today(), useDb.getState().platformSettings.trialDays), aiTasks: 0, messages: 0, apiCalls: 0 });
  useDb.setState({ settings: { ...useDb.getState().settings, [saved.id]: { ...settings, hospital: { ...settings.hospital, name: v.name, legalName: v.name, address: v.city, email: v.email, phone: v.phone }, billing: { ...settings.billing, prefix: "INV" } } } });
  // The same agents and connections every hospital starts with: agents are off until the owner turns them on.
  const own = { hospitalId: saved.id };
  const { agents, integrations } = useDb.getState();
  useDb.setState({
    agents: [...agents, ...seedAgents(new Date()).map((a) => ({ ...a, ...own, id: `${a.id}-${saved.id}`, enabled: false, issue: undefined, completed: 0, failed: 0 }))],
    integrations: [...integrations, ...starters.map((i) => ({ ...i, ...own, id: `${i.id}-${saved.id}`, status: "Not connected" as const }))],
  });
  const branch = await system.branches.create({ name: `${v.name} ${v.city}`, code: v.city.slice(0, 3).toUpperCase().padEnd(3, "X"), city: v.city, address: v.city, phone: v.phone, email: v.email, beds: 0, manager: v.contact, opensAt: "09:00", closesAt: "20:00", status: "Open" }, saved.id);
  await api.users.create({ name: v.contact, email: v.email, phone: v.phone, roleId: "owner", extraPermissions: [], hospitalIds: [saved.id], branchIds: [branch.id], status: "Invited", logins: [] });
  return saved;
}

const STAGES: Tenant["stage"][] = ["Applied", "Documents", "Setup", "Training", "Live"];
export const nextStage = (t: Tenant) => STAGES[STAGES.indexOf(t.stage) + 1];
export const setTenant = (t: Tenant, status: Tenant["status"]) => api.tenants.update(t.id, { status, mrr: status === "Active" ? PLANS[t.plan].price : 0, ...(status === "Active" && { stage: "Live" }) });

/* ---------- Support access: asked for, approved by the hospital, timed, and logged ---------- */

export const requestSupport = (hospitalId: string, reason: string, hours: number) =>
  api.supportGrants.create({ reason, hours, requestedBy: getSession()!.user.name, at: new Date().toISOString(), status: "Requested" }, hospitalId);

export async function decideSupport(g: SupportGrant, approve: boolean) {
  await api.supportGrants.update(g.id, approve ? { status: "Active", decidedBy: getSession()!.user.name, expiresAt: new Date(Date.now() + g.hours * 3_600_000).toISOString() } : { status: "Rejected", decidedBy: getSession()!.user.name });
  void audit(approve ? `Allowed support access for ${g.hours} hours` : "Refused support access", g.id, "Support");
}
export async function endSupport(g: SupportGrant) {
  await api.supportGrants.update(g.id, { status: "Ended" });
  void audit("Ended support access", g.id, "Support");
}
/** A grant counts only while it is approved and its time has not run out. */
export const grantState = (g: SupportGrant, now = Date.now()): SupportGrant["status"] | "Expired" => (g.status === "Active" && Date.parse(g.expiresAt ?? "") <= now ? "Expired" : g.status);
