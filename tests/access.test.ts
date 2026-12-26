import { beforeEach, describe, expect, it, vi } from "vitest";
import { api, ForbiddenError, saveSettings } from "@/lib/api";
import { initialsOf, logoOf } from "@/lib/branding";
import { CLINIC, createDataset, MAIN } from "@/lib/mock-data";
import { grantable, HOSPITAL_PERMISSIONS, PLATFORM_PERMISSIONS } from "@/lib/permissions/permissions";
import { ROLES, type BaseRole } from "@/lib/permissions/roles";
import { busyTimes, isMedicine, visible } from "@/lib/permissions/scope";
import { decideRefund, requestRefund } from "@/lib/services/finance";
import { decideSupport, grantState, requestSupport, saveOwnAccount } from "@/lib/services/people";
import { fileType } from "@/lib/files";
import { addReports, markSeen, removeReport } from "@/lib/services/records";
import { comparable, labRows, medicinesOf, recordsOf } from "@/lib/records";
import { sell } from "@/lib/services/supply";
import { AREAS, findRoute, mayOpen, pathFor, routesOf } from "@/lib/routes/registry";
import { invoiceDue, invoicePaid } from "@/lib/billing";
import { DEMO_ACCOUNTS } from "@/lib/auth/demo";
import { useDb } from "@/store/db";
import { buildSession, useSessionStore } from "@/store/session";
import type { CollectionName, Collections } from "@/types";

vi.mock("@/lib/files", async (real) => {
  const kept = new Map<string, Blob>();
  return { ...(await real<typeof import("@/lib/files")>()), keepFile: async (id: string, f: Blob) => void kept.set(id, f), dropFile: async (id: string) => { const f = kept.get(id); kept.delete(id); return f; }, dropAllFiles: async () => kept.clear() };
});
vi.mock("neev", () => ({ toast: Object.assign(() => 0, { error: () => 0, success: () => 0 }) }));

const db = createDataset();
const as = (role: BaseRole, hospitalId = MAIN, branchId = "all") => {
  const user = db.users.find((u) => u.roleId === role && DEMO_ACCOUNTS.some((a) => a.email === u.email))!;
  return buildSession(user, role === "super_admin" ? "" : hospitalId, branchId, db);
};
const see = <K extends CollectionName>(name: K, role: BaseRole, hospitalId = MAIN) => visible(name, db[name] as Collections[K][], as(role, hospitalId), db);
const signIn = (role: BaseRole, hospitalId = MAIN) => useSessionStore.setState({ checked: true, userId: as(role).user.id, hospitalId: role === "super_admin" ? "" : hospitalId, branchId: "all" });
const now = () => useDb.getState();

describe("the demo", () => {
  it("has one account for each of the ten roles, in the order of the login page", () => {
    expect(DEMO_ACCOUNTS.map((a) => db.users.find((u) => u.email === a.email)?.roleId)).toEqual(ROLES.map((r) => r.id));
  });
  it("stamps every hospital's records with its ID", () => {
    for (const [name, list] of Object.entries(db)) if (Array.isArray(list) && !["users", "tenants", "auditLog", "platformIntegrations"].includes(name)) for (const x of list) expect((x as { hospitalId?: string }).hospitalId, name).toMatch(/^HSP-/);
  });
  it("holds the amounts the brief asks for", () => {
    const own = <T extends { hospitalId: string }>(l: T[]) => l.filter((x) => x.hospitalId === MAIN).length;
    expect([own(db.branches), own(db.doctors), own(db.departments), own(db.patients), own(db.appointments), own(db.staff), own(db.conversations), own(db.activities), own(db.invoices)]).toEqual([3, 15, 8, 100, 50, 15, 20, 10, 15]);
    expect(db.products.filter((p) => p.hospitalId === MAIN && isMedicine(p))).toHaveLength(20);
  });
});

describe("routes", () => {
  it.each(ROLES)("$name can open every link in its own sidebar, and its home", (role) => {
    const s = as(role.id);
    const path = role.home.split("/").slice(2).join("/");
    expect(mayOpen(findRoute(role.area, path)!, s.base, s.can)).toBe(true);
    if (!["owner", "admin"].includes(role.id)) for (const r of routesOf(role.area)) expect(mayOpen(r, s.base, s.can), r.path).toBe(true);
  });
  it("keeps the ten dashboards apart", () => {
    const dashboards = Object.values(AREAS).flat().flatMap((g) => g.routes).filter((r) => r.only);
    for (const role of ROLES) expect(dashboards.filter((r) => mayOpen(r, role.id, as(role.id).can)).length).toBeLessThanOrEqual(1);
  });
  it("has no address twice in one area", () => {
    for (const area of Object.keys(AREAS) as (keyof typeof AREAS)[]) expect(new Set(routesOf(area).map((r) => r.path)).size).toBe(routesOf(area).length);
  });
  it("turns one link into each person's own address", () => {
    expect(pathFor("doctor", { screen: "patient-profile", params: { id: "PT-1" } })).toBe("/doctor/patients/profile?id=PT-1");
    expect(pathFor("hospital", { screen: "settings", params: { section: "whatsapp" } })).toBe("/hospital/settings/whatsapp");
    expect(pathFor("pharmacy", { screen: "patients" })).toBeUndefined();
  });
});

describe("my profile", () => {
  it.each(ROLES)("$name has one, even with a role that allows nothing", (role) => {
    const route = findRoute(role.area, "profile")!;
    expect(route.own).toBe(true);
    expect(mayOpen(route, role.id, () => false)).toBe(true);
  });
  it("changes only the person's own name in greetings, number and photo", async () => {
    useDb.setState({ ...createDataset(), ready: true });
    signIn("receptionist");
    const before = now().users;
    const me = useSessionStore.getState().userId;
    // A form can be tampered with. The extra fields must not get through.
    await saveOwnAccount({ callMe: "Ri", phone: "+91 90000 12345", roleId: "owner", extraPermissions: ["users.edit"], branchIds: ["BR-2"] } as Parameters<typeof saveOwnAccount>[0]);
    expect(now().users.find((u) => u.id === me)).toEqual({ ...before.find((u) => u.id === me), callMe: "Ri", phone: "+91 90000 12345" });
    expect(now().users.filter((u) => u.id !== me)).toEqual(before.filter((u) => u.id !== me));
  });
});

describe("what each role sees", () => {
  it("keeps hospitals apart, for the same owner", () => {
    expect(see("patients", "owner")).toHaveLength(100);
    expect(see("patients", "owner", CLINIC)).toHaveLength(10);
    expect(see("patients", "owner", CLINIC).every((p) => p.hospitalId === CLINIC)).toBe(true);
  });
  it("shows Hospital OS staff no hospital records at all", () => {
    for (const name of ["patients", "appointments", "notes", "vitals", "conversations", "invoices"] as const) expect(see(name, "super_admin"), name).toHaveLength(0);
    expect(as("super_admin").can("patients.view")).toBe(false);
  });
  it("shows a doctor only their own patients and visits", () => {
    const me = as("doctor").user.doctorId;
    const visits = see("appointments", "doctor");
    expect(visits.length).toBeGreaterThan(0);
    expect(visits.every((a) => a.doctorId === me)).toBe(true);
    const mine = new Set(db.appointments.filter((a) => a.doctorId === me).map((a) => a.patientId));
    expect(see("patients", "doctor").every((p) => mine.has(p.id))).toBe(true);
    expect(see("notes", "doctor").every((n) => mine.has(n.patientId))).toBe(true);
  });
  it("lets a doctor see one more patient once the record is shared", () => {
    const other = db.patients.find((p) => p.hospitalId === MAIN && !see("patients", "doctor").includes(p))!;
    const shared = { ...db, patients: db.patients.map((p) => (p.id === other.id ? { ...p, sharedWith: ["DOC-3"] } : p)) };
    expect(visible("patients", shared.patients, as("doctor"), shared).some((p) => p.id === other.id)).toBe(true);
  });
  it("shows a nurse only assigned patients", () => {
    const list = see("patients", "nurse");
    expect(list.length).toBeGreaterThan(3);
    expect(list.every((p) => p.nurseId === as("nurse").user.staffId)).toBe(true);
  });
  it("shows a patient only themselves", () => {
    expect(see("patients", "patient").map((p) => p.id)).toEqual(["PT-1001"]);
    for (const name of ["appointments", "invoices", "conversations", "notes"] as const) expect(see(name, "patient").every((x) => (x as { patientId?: string }).patientId === "PT-1001"), name).toBe(true);
    expect(see("staff", "patient")).toHaveLength(0);
    expect(see("invoices", "patient").length).toBeGreaterThan(0);
  });
  it("splits the stock between pharmacy and store", () => {
    expect(see("products", "pharmacist").every(isMedicine)).toBe(true);
    expect(see("products", "store_manager").some(isMedicine)).toBe(false);
  });
  it("limits a receptionist to assigned branches", () => {
    expect(new Set(see("appointments", "receptionist").map((a) => a.branchId))).toEqual(new Set(["BR-1", "BR-3"]));
  });
  it("hides names on other people's bookings but keeps the slot taken", () => {
    const busy = busyTimes(as("doctor"), db);
    expect(busy).toHaveLength(50);
    expect(busy.filter((a) => a.doctorId !== "DOC-3").every((a) => a.patientName === "Booked" && !a.phone && !a.patientId)).toBe(true);
  });
  it("gives medical information to clinical roles only", () => {
    expect(ROLES.filter((r) => r.permissions.includes("patients.view_medical_history")).map((r) => r.id)).toEqual(["doctor", "nurse"]);
  });
});

describe("a patient's records", () => {
  const files = (role: BaseRole) => {
    const patient = see("patients", role).find((p) => p.id === "PT-1001");
    return patient && recordsOf({ patient, notes: see("notes", role).filter((n) => n.patientId === patient.id), doctors: db.doctors });
  };
  it("shows the patient films, reports, prescriptions and only their own bills", () => {
    const [patient] = see("patients", "patient");
    const list = recordsOf({ patient, notes: see("notes", "patient"), invoices: see("invoices", "patient"), doctors: db.doctors });
    expect(new Set(list.map((f) => f.kind))).toEqual(new Set(["scan", "report", "prescription", "bill"]));
    expect(list.filter((f) => f.invoice).every((f) => f.invoice!.patientId === "PT-1001")).toBe(true);
    expect(list.map((f) => f.date)).toEqual(list.map((f) => f.date).sort().reverse());
  });
  it("shows the treating doctor the same clinical files, written by any doctor", () => {
    expect(files("doctor")!.map((f) => f.id)).toEqual(files("patient")!.map((f) => f.id));
    expect(as("doctor").can("billing.view")).toBe(false);
  });
  it("opens the records to clinical roles and to no other staff", () => {
    for (const r of ROLES) expect(as(r.id).can("patients.view_medical_history"), r.id).toBe(["doctor", "nurse"].includes(r.id));
  });
  it("finds the earlier film of the same part, to compare", () => {
    const films = files("doctor")!.filter((f) => f.title === "Chest X-ray");
    expect(comparable(files("doctor")!, films[0]).map((f) => f.id)).toEqual([films[1].id]);
  });
  it("puts finished medicines after the ones taken now", () => {
    const [patient] = see("patients", "patient");
    const list = medicinesOf(patient, see("notes", "patient"), db.doctors, "2099-01-01");
    expect(list.filter((m) => m.to).every((m) => !m.now)).toBe(true);
    expect(list.findIndex((m) => !m.now)).toBeGreaterThanOrEqual(list.filter((m) => m.now).length);
  });
  it("prints laboratory numbers that agree with each other and never change", () => {
    const at = (id: string, sample: "blood-count" | "lipids") => labRows({ id, sample, name: "", kind: "", size: 0, uploadedOn: "2026-01-01" }, true);
    const n = (rows: ReturnType<typeof at>, t: string) => Number(rows.find((r) => r.test.startsWith(t))!.value.replace(/,/g, ""));
    for (let i = 0; i < 40; i++) {
      const blood = at(`D-${i}`, "blood-count");
      expect(blood).toEqual(at(`D-${i}`, "blood-count"));
      expect(Math.abs((n(blood, "Packed") * 10) / n(blood, "Red") - n(blood, "MCV"))).toBeLessThan(0.6);
      const fats = at(`D-${i}`, "lipids");
      expect(n(fats, "Total")).toBe(n(fats, "HDL") + n(fats, "LDL") + n(fats, "VLDL"));
    }
  });
});

describe("reports from other labs", () => {
  // The browser's file store is not here in the tests, so the services are tried without it.
  const add = (id: string) => addReports(id, { kind: "Blood or urine test", lab: "City Lab", testedOn: "2026-01-05", note: "Fasting", files: [new File(["%PDF"], "scan.pdf", { type: "application/pdf" })] });
  const docs = () => now().patients.find((p) => p.id === "PT-1001")!.documents;
  beforeEach(() => { useDb.setState({ ...createDataset(), ready: true }); });

  it("lets a patient add to their own record, and nobody else's", async () => {
    signIn("patient");
    const before = now().patients;
    await add("PT-1001");
    expect(docs()[0]).toMatchObject({ from: "patient", lab: "City Lab", testedOn: "2026-01-05", kind: "PDF" });
    expect(now().patients.filter((p) => p.id !== "PT-1001")).toEqual(before.filter((p) => p.id !== "PT-1001"));
    await expect(add("PT-1002")).rejects.toThrow(/own record/);
    // Straight through the data layer it is refused: there a patient could replace what the hospital wrote.
    await expect(api.patients.update("PT-1001", { documents: [] })).rejects.toThrow();
  });
  it("lets a patient take back their own file, never a hospital report", async () => {
    signIn("patient");
    const [mine] = await add("PT-1001");
    await expect(removeReport("PT-1001", docs().find((d) => d.sample)!)).rejects.toThrow();
    const undo = await removeReport("PT-1001", mine);
    expect(docs().some((d) => d.id === mine.id)).toBe(false);
    await undo();
    expect(docs()[0].id).toBe(mine.id);
  });
  it("shows it to the doctor as new until the doctor opens it", async () => {
    signIn("patient");
    const [d] = await add("PT-1001");
    signIn("nurse");
    await markSeen("PT-1001", d.id);
    expect(docs()[0].seen).toBeUndefined();
    signIn("doctor");
    await expect(removeReport("PT-1001", d)).rejects.toThrow();
    await markSeen("PT-1001", d.id);
    expect(docs()[0].seen?.by).toMatch(/^Dr\. /);
  });
  it("takes PDFs, photos and videos, and nothing else", async () => {
    expect([["a.pdf", "application/pdf"], ["a.jpg", "image/jpeg"], ["a.mov", "video/quicktime"], ["a.svg", "image/svg+xml"], ["a.html", "text/html"]].map(([name, type]) => fileType({ name, type }))).toEqual(["pdf", "image", "video", undefined, undefined]);
    signIn("patient");
    await expect(addReports("PT-1001", { kind: "Something else", files: [new File(["x"], "a.html", { type: "text/html" })] })).rejects.toThrow(/PDF, a photo or a video/);
  });
  it("writes the file's number in the audit log, not the lab or the note", async () => {
    signIn("patient");
    await add("PT-1001");
    await vi.waitFor(() => expect(now().auditLog[0].action).toBe("Added own report"));
    expect(JSON.stringify(now().auditLog[0])).not.toMatch(/City Lab|Fasting/);
  });
});

describe("the hospital's logo", () => {
  const PICTURE = "data:image/webp;base64,AAAA";
  beforeEach(() => { useDb.setState({ ...createDataset(), ready: true }); });
  it("is changed by the owner for their own hospital only", async () => {
    signIn("owner");
    const other = now().settings[CLINIC];
    await saveSettings("hospital", { ...now().settings[MAIN].hospital, logo: PICTURE });
    expect(logoOf(MAIN, now().settings[MAIN])).toBe(PICTURE);
    expect(now().settings[CLINIC]).toBe(other);
  });
  it("can't be changed by the front desk, a doctor or a patient", async () => {
    for (const r of ["receptionist", "doctor", "patient"] as const) {
      signIn(r);
      await expect(saveSettings("hospital", { ...now().settings[MAIN].hospital, logo: PICTURE }), r).rejects.toThrow(ForbiddenError);
    }
  });
  it("falls back to initials when removed or never chosen", () => {
    const { hospital } = now().settings[MAIN];
    expect(logoOf(MAIN, now().settings[MAIN])).toMatch(/^data:image/);
    expect(logoOf(MAIN, { ...now().settings[MAIN], hospital: { ...hospital, logo: "" } })).toBe("");
    expect(logoOf("HSP-new", now().settings[MAIN])).toBe("");
    expect([initialsOf("Aarohan Hospitals"), initialsOf("Tulsi"), initialsOf("  ")]).toEqual(["AH", "T", "H"]);
  });
});

describe("custom roles", () => {
  it("can never hold a platform permission", () => {
    const user = { ...as("receptionist").user, customRoleId: "ROL-X", extraPermissions: ["platform.view" as const] };
    const s = buildSession(user, MAIN, "all", { ...db, roles: [{ id: "ROL-X", hospitalId: MAIN, name: "X", description: "", base: "receptionist", permissions: ["platform.manage_users", "billing.view"] }] });
    expect(s.can("billing.view")).toBe(true);
    for (const [p] of PLATFORM_PERMISSIONS) expect(s.can(p)).toBe(false);
    expect(grantable([...HOSPITAL_PERMISSIONS])).toHaveLength(HOSPITAL_PERMISSIONS.length);
  });
});

describe("changes", () => {
  beforeEach(() => useDb.setState({ ...createDataset(), ready: true }));

  it("refuses what a role may not do", async () => {
    signIn("receptionist");
    await expect(api.invoices.create({} as never)).rejects.toThrow(ForbiddenError);
    await expect(api.doctors.update("DOC-1", { fee: 1 })).rejects.toThrow(ForbiddenError);
    signIn("doctor");
    await expect(api.doctors.update("DOC-1", { status: "Unavailable" })).rejects.toThrow(ForbiddenError);
    await api.doctors.update("DOC-3", { status: "Unavailable" });
    expect(now().doctors.find((d) => d.id === "DOC-3")!.status).toBe("Unavailable");
  });
  it("refuses a record of another hospital, or of another patient", async () => {
    signIn("owner");
    await expect(api.patients.update("PT-N1", { city: "x" })).rejects.toThrow(ForbiddenError);
    signIn("patient");
    await expect(api.patients.update("PT-1002", { city: "x" })).rejects.toThrow(ForbiddenError);
    await expect(api.patients.update("PT-1001", { allergies: [] })).rejects.toThrow(ForbiddenError);
  });
  it("refuses to hand out the platform role", async () => {
    signIn("owner");
    await expect(api.users.update("USR-5", { roleId: "super_admin" })).rejects.toThrow(ForbiddenError);
    await expect(api.users.update("USR-1", { name: "x" })).rejects.toThrow(ForbiddenError);
  });
  it("logs a refusal without naming a patient", async () => {
    signIn("patient");
    await api.patients.update("PT-1002", { city: "x" }).catch(() => {});
    await vi.waitFor(() => expect(now().auditLog[0].action).toBe("Refused a change"));
    expect(JSON.stringify(now().auditLog[0])).not.toMatch(/PT-1002/);
  });
  it("pays a refund back only after someone with the right approves it", async () => {
    signIn("accountant");
    const invoice = now().invoices.find((i) => i.payments.length && !now().refunds.some((r) => r.invoiceId === i.id) && invoiceDue(i) === 0)!;
    await requestRefund(invoice, { amount: 100, method: "UPI", reason: "test" });
    const refund = now().refunds[0];
    await expect(decideRefund(refund, true)).rejects.toThrow(ForbiddenError);
    signIn("owner");
    await decideRefund(refund, true);
    const after = now().invoices.find((i) => i.id === invoice.id)!;
    expect(invoicePaid(after)).toBe(invoicePaid(invoice) - 100);
    expect(invoiceDue(after)).toBe(0);
  });
  it("opens support access only when the hospital says yes, and only for a time", async () => {
    signIn("super_admin");
    await requestSupport(MAIN, "test", 1);
    const asked = now().supportGrants[0];
    expect(asked.hospitalId).toBe(MAIN);
    await expect(decideSupport(asked, true)).rejects.toThrow(ForbiddenError);
    signIn("owner");
    await decideSupport(asked, true);
    const grant = now().supportGrants.find((g) => g.id === asked.id)!;
    expect(grantState(grant)).toBe("Active");
    expect(grantState(grant, Date.now() + 61 * 60_000)).toBe("Expired");
  });
  it("sells medicines out of stock, and no more than there is", async () => {
    signIn("pharmacist");
    const p = now().products.find((x) => isMedicine(x) && x.quantity > 5 && x.expiry > "2027")!;
    await sell(p.id, 2, "Cash");
    expect(now().products.find((x) => x.id === p.id)!.quantity).toBe(p.quantity - 2);
    await expect(sell(p.id, 1_000_000, "Cash")).rejects.toThrow(/in stock/);
  });
});
