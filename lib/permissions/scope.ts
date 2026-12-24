import type { Session } from "@/store/session";
import type { Appointment, CollectionName, Collections, Product, Settings } from "@/types";
import type { Dataset } from "@/lib/mock-data";

// Which records a person sees. Hospital first, then branch, then the limits of their role.
// Every hook reads through here, so a screen can't show another hospital's or another doctor's records.

const PLATFORM = new Set<CollectionName>(["users", "tenants", "auditLog", "platformIntegrations"]);
const SUPPLIES = new Set(["Consumable", "Device", "Equipment"]);
export const isMedicine = (p: Pick<Product, "category">) => !SUPPLIES.has(p.category);

type Tables = Pick<Dataset, CollectionName>;

/** The patients a doctor or nurse may open, by ID. Undefined means no limit. */
export function patientLimit(session: Session, db: Tables): Set<string> | undefined {
  const { scope, user } = session;
  if (scope === "own-patients")
    return new Set([...db.appointments.filter((a) => a.doctorId === user.doctorId).map((a) => a.patientId), ...db.patients.filter((p) => user.doctorId && p.sharedWith?.includes(user.doctorId)).map((p) => p.id)]);
  if (scope === "assigned-patients") return new Set(db.patients.filter((p) => p.nurseId && p.nurseId === user.staffId).map((p) => p.id));
  if (scope === "self") return new Set(user.patientId ? [user.patientId] : []);
  return undefined;
}

export function visible<K extends CollectionName>(name: K, list: Collections[K][], session: Session | null, db: Tables): Collections[K][] {
  if (!session) return [];
  type Row = { id: string; hospitalId?: string; branchId?: string; patientId?: string; doctorId?: string; productId?: string; hospitalIds?: string[]; items?: { productId?: string }[] };
  let rows = list as unknown as Row[];
  if (name === "users") {
    if (session.base !== "super_admin") rows = rows.filter((u) => u.hospitalIds?.includes(session.hospitalId));
  } else if (PLATFORM.has(name)) {
    if (session.base !== "super_admin") rows = name === "auditLog" ? rows.filter((x) => x.hospitalId === session.hospitalId) : [];
  } else {
    // Platform staff belong to no hospital, so they get no hospital's records.
    rows = rows.filter((x) => x.hospitalId === session.hospitalId);
  }

  // Patients and their records can move between branches, so branch limits apply to operations only.
  if (session.base !== "super_admin" && session.scope !== "self" && !["branches", "patients", "doctors", "users"].includes(name)) rows = rows.filter((x) => !x.branchId || session.branchIds.includes(x.branchId));
  if (name === "branches" && session.base !== "patient") rows = rows.filter((x) => session.branchIds.includes(x.id));

  const allowed = patientLimit(session, db);
  if (allowed) {
    if (name === "patients") rows = rows.filter((x) => allowed.has(x.id));
    else if (name === "appointments") rows = rows.filter((x) => (session.scope === "own-patients" ? x.doctorId === session.user.doctorId : allowed.has(x.patientId!)));
    else if (["conversations", "invoices", "vitals", "notes", "followUps", "clinicalTasks"].includes(name)) rows = rows.filter((x) => x.patientId && allowed.has(x.patientId));
    // Notices name patients, so people with a limited list do not get the hospital's.
    else if (name === "notifications") rows = [];
    else if (session.scope === "self" && !["doctors", "departments", "branches"].includes(name)) rows = [];
  }

  if (session.scope === "medicines" || session.scope === "supplies") {
    const mine = new Set(db.products.filter((p) => isMedicine(p) === (session.scope === "medicines")).map((p) => p.id));
    if (name === "products") rows = rows.filter((x) => mine.has(x.id));
    else if (name === "movements" || name === "sales" || name === "stockRequests") rows = rows.filter((x) => mine.has(x.productId!));
    else if (name === "purchaseOrders") rows = rows.filter((x) => x.items?.some((i) => mine.has(i.productId!)));
  }
  return rows as unknown as Collections[K][];
}

/** Everyone's bookings, with the patient removed from the ones this person may not see. For working out free slots. */
export function busyTimes(session: Session | null, db: Tables): Appointment[] {
  if (!session) return [];
  const seen = new Set(visible("appointments", db.appointments, session, db).map((a) => a.id));
  return db.appointments
    .filter((a) => a.hospitalId === session.hospitalId)
    .map((a) => (seen.has(a.id) ? a : { ...a, id: `busy-${a.doctorId}-${a.date}-${a.time}`, patientId: "", patientName: "Booked", phone: "", reason: "", age: 0 }));
}

export type HospitalData = Omit<Dataset, "settings"> & { settings: Settings };

/** Only one hospital's records and settings. */
export function oneHospital(db: Dataset, hospitalId: string): HospitalData {
  const mine = Object.fromEntries(Object.entries(db).map(([name, v]) => [name, Array.isArray(v) && !PLATFORM.has(name as CollectionName) ? (v as { hospitalId?: string }[]).filter((x) => x.hospitalId === hospitalId) : v]));
  return { ...(mine as unknown as HospitalData), settings: db.settings[hospitalId] };
}
