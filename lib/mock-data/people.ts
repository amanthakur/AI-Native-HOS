import type { Appointment, AppUser, ClinicalTask, ConsultationNote, FollowUp, ISODate, Patient, PharmacySale, Product, Refund, StockRequest, Vitals, Invoice } from "@/types";
import { addDays } from "@/lib/utils/dates";
import { seeded } from "./random";

/** The nurse and the doctor behind the demo accounts. */
export const DEMO_NURSE = "STF-008";
export const DEMO_DOCTOR = "DOC-3";

const ago = (now: Date, minutes: number) => new Date(now.getTime() - minutes * 60_000).toISOString();

type UserRow = [name: string, email: string, roleId: AppUser["roleId"], hospitals: string[], branches: string[], more?: Partial<AppUser>];
const HSP = ["HSP-1"];
const rows: UserRow[] = [
  ["Kiran Desai", "superadmin", "super_admin", [], []],
  ["Vikram Rao", "owner", "owner", ["HSP-1", "HSP-2"], ["BR-1", "BR-2", "BR-3", "BR-N1"]],
  ["Meera Nair", "admin", "admin", HSP, ["BR-1", "BR-2", "BR-3"], { staffId: "STF-001" }],
  ["Dr. Rajesh Sharma", "doctor", "doctor", HSP, ["BR-1"], { doctorId: DEMO_DOCTOR, departmentId: "DEP-2" }],
  ["Riya Kamble", "reception", "receptionist", HSP, ["BR-1", "BR-3"], { staffId: "STF-005" }],
  ["Imran Khan", "pharmacy", "pharmacist", HSP, ["BR-1"], { staffId: "STF-011" }],
  ["Neelam Gupta", "finance", "accountant", HSP, ["BR-1", "BR-2", "BR-3"], { staffId: "STF-014" }],
  ["Anjali Thomas", "nurse", "nurse", HSP, ["BR-1"], { staffId: DEMO_NURSE, departmentId: "DEP-2" }],
  ["Santosh Kale", "inventory", "store_manager", HSP, ["BR-1", "BR-2", "BR-3"], { staffId: "STF-015" }],
  ["Ananya Kulkarni", "patient", "patient", HSP, ["BR-1"], { patientId: "PT-1001", phone: "+91 90000 40001" }],
  ["Dr. Lakshmi Narayanan", "lakshmi", "doctor", HSP, ["BR-2"], { doctorId: "DOC-4", departmentId: "DEP-2" }],
  ["Aditya Pawar", "aditya", "receptionist", HSP, ["BR-2"], { staffId: "STF-006" }],
  ["Pallavi Gite", "pallavi", "admin", HSP, ["BR-3"], { staffId: "STF-004", status: "Invited" }],
  ["Swati Bhagat", "swati", "pharmacist", HSP, ["BR-2"], { staffId: "STF-012", status: "Inactive" }],
  ["Rohini Mane", "support", "super_admin", [], []],
];

export function seedUsers(now: Date): AppUser[] {
  const devices = ["Chrome on Windows", "Safari on iPhone", "Chrome on Android", "Edge on Windows"];
  return rows.map(([name, email, roleId, hospitalIds, branchIds, more], i) => ({
    id: `USR-${i + 1}`, name, roleId, hospitalIds, branchIds, email: `${email}@demo.hospitalos.in`, phone: `+91 90000 70${String(i + 1).padStart(3, "0")}`, extraPermissions: [], status: "Active",
    logins: more?.status === "Invited" ? [] : [40 + i * 55, 1500 + i * 40, 4400 + i * 25].map((m, n) => ({ at: ago(now, m), device: devices[(i + n) % 4], ok: !(i % 5 === 2 && n === 1) })),
    ...more,
  }));
}

/** Gives the demo nurse her patients: the ones seen at Baner today and tomorrow. */
export function assignNurse(patients: Patient[], appointments: Appointment[], today: ISODate): Patient[] {
  const hers = new Set(appointments.filter((a) => a.branchId === "BR-1" && a.date >= today && a.date <= addDays(today, 1) && a.status !== "Cancelled").slice(0, 10).map((a) => a.patientId));
  hers.add("PT-1001");
  return patients.map((p) => (hers.has(p.id) ? { ...p, nurseId: DEMO_NURSE } : p));
}

/** So that the front desk has people waiting whenever the demo opens, one of them for the demo doctor. */
export function someoneIsWaiting(appointments: Appointment[], today: ISODate, now: Date): Appointment[] {
  const his = (a: Appointment) => Number(a.doctorId === DEMO_DOCTOR);
  const waiting = appointments.filter((a) => a.branchId === "BR-1" && a.date === today && a.status === "Confirmed").sort((a, b) => his(b) - his(a) || a.time.localeCompare(b.time)).slice(0, 3).map((a) => a.id);
  return appointments.map((a) => (waiting.includes(a.id) ? { ...a, status: "Checked in", checkedInAt: ago(now, 8 + waiting.indexOf(a.id) * 9) } : a.status === "Checked in" ? { ...a, checkedInAt: ago(now, 14) } : a));
}

/** Gives the demo patient a past visit to look back at. */
export function withPastVisit(appointments: Appointment[], patient: Patient, today: ISODate): Appointment[] {
  const past = appointments.find((a) => a.date < today && a.status === "Completed" && a.branchId === "BR-1" && a.departmentId === "DEP-1") ?? appointments.find((a) => a.date < today && a.status === "Completed" && a.age > 17);
  return appointments.map((a) => (a === past ? { ...a, patientId: patient.id, patientName: patient.name, phone: patient.phone, age: patient.age, gender: patient.gender } : a));
}

export function seedVitals(now: Date, patients: Patient[]): Vitals[] {
  const r = seeded(91);
  const mine = patients.filter((p) => p.nurseId === DEMO_NURSE);
  return mine.slice(0, 6).map((p, i) => ({
    id: `VIT-${i + 1}`, patientId: p.id, at: ago(now, 1440 * (3 + i * 6)), by: "Anjali Thomas",
    systolic: r.int(112, 142), diastolic: r.int(70, 90), pulse: r.int(64, 92), temperature: 36 + r.int(4, 11) / 10, spo2: r.int(96, 99), weight: r.int(48, 84),
  }));
}

export function seedNotes(now: Date, appointments: Appointment[]): ConsultationNote[] {
  const seen = appointments.filter((a) => a.doctorId === DEMO_DOCTOR && a.patientId !== "PT-1001").slice(0, 4);
  const list: Omit<ConsultationNote, "id">[] = [
    { patientId: "PT-1001", doctorId: "DOC-1", at: ago(now, 1440 * 41), text: "Demo note. Routine review. Referred to Cardiology for an opinion.", medicines: [{ name: "Telmisartan 40 mg", dose: "1 tablet in the morning", days: 30 }, { name: "Vitamin D3 60,000 IU", dose: "1 capsule a week", days: 56 }] },
    { patientId: "PT-1001", doctorId: "DOC-1", at: ago(now, 1440 * 160), text: "Demo note. Annual health check. Reports shared with the patient.", medicines: [] },
    ...seen.map((a, i) => ({ patientId: a.patientId, doctorId: a.doctorId, at: ago(now, 1440 * (20 + i * 9)), text: ["Demo note. Follow-up after ECG. Next review in a month.", "Demo note. Reports reviewed with the patient.", "Demo note. First visit. Tests ordered.", "Demo note. Doing well. Continue as before."][i], medicines: i % 2 ? [] : [{ name: "Atorvastatin 10 mg", dose: "1 tablet at night", days: 30 }] })),
  ];
  return list.map((n, i) => ({ ...n, id: `NOTE-${i + 1}` }));
}

export function seedFollowUps(today: ISODate, patients: Patient[], appointments: Appointment[]): FollowUp[] {
  const his = [...new Set(appointments.filter((a) => a.doctorId === DEMO_DOCTOR).map((a) => a.patientId))];
  const hers = patients.filter((p) => p.nurseId === DEMO_NURSE && !his.includes(p.id)).map((p) => p.id);
  const reasons = ["Review test reports", "Blood pressure check", "Repeat ECG", "Dressing change", "Call about recovery", "Review after one month"];
  return [...his.slice(0, 4), ...hers.slice(0, 3)].map((patientId, i) => ({ id: `FU-${i + 1}`, patientId, doctorId: his.includes(patientId) ? DEMO_DOCTOR : appointments.find((a) => a.patientId === patientId)!.doctorId, dueOn: addDays(today, [-1, 0, 2, 5, 1, 0, 3][i]), reason: reasons[i % 6], status: i === 3 ? "Booked" : "Pending" }));
}

export function seedClinicalTasks(today: ISODate, patients: Patient[], appointments: Appointment[]): ClinicalTask[] {
  const his = [...new Set(appointments.filter((a) => a.doctorId === DEMO_DOCTOR).map((a) => a.patientId))];
  const hers = patients.filter((p) => p.nurseId === DEMO_NURSE).map((p) => p.id);
  const nurse = ["Record vitals before the visit", "Collect earlier reports", "Prepare the ECG room", "Explain fasting before the blood test", "Call about the missed follow-up"];
  const doctor = ["Sign the discharge summary", "Review the echo report", "Reply to the referring doctor", "Complete yesterday’s consultation note"];
  const row = (title: string, patientId: string, assigneeId: string, n: number, by: string): ClinicalTask => ({ id: "", title, patientId, assigneeId, dueAt: new Date(`${today}T${11 + n}:30:00`).toISOString(), priority: n === 0 ? "Urgent" : "Normal", done: false, createdBy: by });
  return [...nurse.map((t, i) => row(t, hers[i % hers.length], DEMO_NURSE, i, "Dr. Rajesh Sharma")), ...doctor.map((t, i) => row(t, his[i % his.length], DEMO_DOCTOR, i, "Anjali Thomas"))].map((t, i) => ({ ...t, id: `CT-${i + 1}`, done: i === 4 }));
}

export function seedRefunds(now: Date, invoices: Invoice[]): Refund[] {
  const paid = invoices.filter((i) => i.payments.length);
  const rows: [number, number, string, Refund["status"]][] = [[0, 700, "Visit cancelled by the doctor", "Requested"], [2, 500, "Charged twice for the X-ray", "Requested"], [6, 450, "Test not done", "Approved"], [8, 300, "Patient changed their mind after the visit", "Rejected"]];
  return rows.map(([n, amount, reason, status], i) => ({ id: `REF-${i + 1}`, invoiceId: paid[n].id, patientName: paid[n].patientName, branchId: paid[n].branchId, amount, reason, status, method: paid[n].payments[0].method, requestedBy: "Neelam Gupta", at: ago(now, 90 + i * 700), decidedBy: status === "Requested" ? undefined : "Vikram Rao" }));
}

export function seedSales(now: Date, today: ISODate, products: Product[]): PharmacySale[] {
  const start = new Date(`${today}T00:00:30`).getTime();
  return ([[0, 4, "UPI"], [7, 2, "Cash"], [3, 3, "UPI"], [14, 1, "Card"], [8, 5, "Cash"], [5, 2, "UPI"], [10, 1, "Card"]] as const).map(([p, quantity, method], i) => ({
    id: `SALE-${i + 1}`, productId: products[p].id, productName: products[p].name, quantity, amount: quantity * products[p].sellingPrice, method, by: "Imran Khan", at: new Date(Math.max(start, now.getTime() - (i * 24 + 6) * 60_000)).toISOString(),
  }));
}

export function seedStockRequests(now: Date, products: Product[]): StockRequest[] {
  const at = (name: string) => products.find((p) => p.name.startsWith(name))!;
  return ([["Surgical gloves", 4, "Orthopaedics", "Rekha Solanki", "Pending"], ["Digital thermometer", 6, "Paediatrics", "Rekha Solanki", "Pending"], ["Syringe 5 ml", 5, "General Medicine", "Anjali Thomas", "Pending"], ["Cotton roll", 3, "Cardiology", "Anjali Thomas", "Issued"]] as const).map(([name, quantity, department, requestedBy, status], i) => ({ id: `REQ-${i + 1}`, productId: at(name).id, productName: at(name).name, quantity, department, requestedBy, status, at: ago(now, 45 + i * 130) }));
}
