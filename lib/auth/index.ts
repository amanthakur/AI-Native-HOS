import type { AppUser } from "@/types";
import { audit, loadAll, system } from "@/lib/api";
import { roleOf } from "@/lib/permissions/roles";
import { useDb } from "@/store/db";
import { endSession, startSession } from "@/store/session";
import { DEMO_CODE, DEMO_PASSWORD } from "./demo";

const digits = (s: string) => s.replace(/\D/g, "").slice(-10);

export async function findAccount(identity: string): Promise<AppUser | undefined> {
  if (!useDb.getState().ready) await loadAll();
  const text = identity.trim().toLowerCase();
  return useDb.getState().users.find((u) => u.email.toLowerCase() === text || (digits(text).length === 10 && !text.includes("@") && digits(u.phone) === digits(text)));
}

const device = () => (/Mobi|Android|iPhone/.test(navigator.userAgent) ? "Phone browser" : "Computer browser");

/** Checks the demo password or code. Throws a message a person can act on. */
export async function signIn(identity: string, secret: { password: string } | { code: string }): Promise<AppUser> {
  const user = await findAccount(identity);
  const right = "password" in secret ? secret.password === DEMO_PASSWORD : secret.code === DEMO_CODE;
  if (!user || !right) {
    if (user) await system.users.update(user.id, { logins: [{ at: new Date().toISOString(), device: device(), ok: false }, ...user.logins].slice(0, 20) });
    void audit("Failed sign-in", user?.id ?? "unknown account", "Sign-in", { name: "Unknown", role: "Not signed in", hospitalId: user?.hospitalIds[0] });
    // One message for both, so the form does not tell a stranger which accounts exist.
    throw new Error("password" in secret ? "The email, mobile number or password is wrong. The demo password is shown on this page." : "That code is wrong. The demo code is shown above.");
  }
  if (user.status === "Invited") throw new Error("This invitation has not been accepted yet. An administrator can activate the account in User Management.");
  if (user.status === "Inactive") throw new Error("This account is deactivated. Ask your administrator to switch it on again.");
  if (useDb.getState().platformSettings.maintenance && user.roleId !== "super_admin") throw new Error("Hospital OS is under maintenance. Try again later.");
  const hospitals = useDb.getState().tenants.filter((t) => user.hospitalIds.includes(t.id));
  if (hospitals.length && hospitals.every((t) => t.status === "Suspended")) throw new Error("This hospital’s subscription is suspended. Ask the hospital owner to contact Hospital OS.");
  return user;
}

/** Opens the session once the place is known. */
export async function enter(user: AppUser, hospitalId: string, branchId: string, remember: boolean) {
  startSession(user, hospitalId, branchId, remember);
  await system.users.update(user.id, { logins: [{ at: new Date().toISOString(), device: device(), ok: true }, ...user.logins].slice(0, 20), mustReset: false });
  void audit("Signed in", user.id, "Sign-in");
  return roleOf(user.roleId).home;
}

export function signOut() {
  void audit("Signed out", "this browser", "Sign-in");
  endSession();
}

/** Hospitals and branches a person can work in. */
export function placesOf(user: AppUser) {
  const { tenants, branches } = useDb.getState();
  return tenants.filter((t) => user.hospitalIds.includes(t.id) && t.status !== "Suspended").map((t) => ({ hospital: t, branches: branches.filter((b) => b.hospitalId === t.id && user.branchIds.includes(b.id)) }));
}
