import type { Branch, Department, Doctor, Integration, ISODate, Role, Service, Settings, Staff } from "@/types";
import { addDays } from "@/lib/utils/dates";

// Fictional hospital, people and numbers. Any likeness to a real one is a coincidence.

export const branches: Branch[] = [
  { id: "BR-1", name: "Aarohan Baner", code: "BNR", city: "Pune", address: "14 Riverside Road, Baner, Pune 411045", phone: "+91 90000 10001", email: "baner@aarohan.example", beds: 120, manager: "Sunita Rane", opensAt: "08:00", closesAt: "21:00", status: "Open" },
  { id: "BR-2", name: "Aarohan Andheri", code: "AND", city: "Mumbai", address: "7 Station View, Andheri East, Mumbai 400069", phone: "+91 90000 10002", email: "andheri@aarohan.example", beds: 85, manager: "Farhan Qureshi", opensAt: "08:00", closesAt: "22:00", status: "Open" },
  { id: "BR-3", name: "Aarohan Nashik", code: "NSK", city: "Nashik", address: "52 College Road, Nashik 422005", phone: "+91 90000 10003", email: "nashik@aarohan.example", beds: 40, manager: "Pallavi Gite", opensAt: "09:00", closesAt: "20:00", status: "Open" },
];

export const departments: Department[] = [
  { id: "DEP-1", name: "General Medicine", description: "First visits, fevers, long-term follow-up", defaultFee: 600, headId: "DOC-1", status: "Active", keywords: ["general", "physician", "medicine", "gp", "family doctor", "checkup", "check-up", "check up"] },
  { id: "DEP-2", name: "Cardiology", description: "Heart and blood pressure clinics", defaultFee: 1200, headId: "DOC-3", status: "Active", keywords: ["cardio", "heart"] },
  { id: "DEP-3", name: "Orthopaedics", description: "Bones, joints and physiotherapy", defaultFee: 1000, headId: "DOC-5", status: "Active", keywords: ["ortho", "bone", "joint", "physio"] },
  { id: "DEP-4", name: "Paediatrics", description: "Children up to 16 and vaccinations", defaultFee: 700, headId: "DOC-7", status: "Active", keywords: ["paed", "pediatric", "child", "vaccin", "baby"] },
  { id: "DEP-5", name: "Gynaecology", description: "Women’s health and antenatal care", defaultFee: 900, headId: "DOC-9", status: "Active", keywords: ["gynae", "gyne", "obstetric", "antenatal", "women"] },
  { id: "DEP-6", name: "Dermatology", description: "Skin, hair and nails", defaultFee: 800, headId: "DOC-11", status: "Active", keywords: ["derma", "skin", "hair"] },
  { id: "DEP-7", name: "ENT", description: "Ear, nose and throat", defaultFee: 750, headId: "DOC-13", status: "Active", keywords: ["ent", "ear", "nose", "throat"] },
  { id: "DEP-8", name: "Neurology", description: "Brain, nerves and headache clinic", defaultFee: 1400, headId: "DOC-15", status: "Active", keywords: ["neuro", "brain", "nerve"] },
];

type Row = [name: string, gender: "Female" | "Male", specialization: string, dep: number, branch: number, qualification: string, years: number, fee: number, days: number[], start: string, end: string, slot: number, languages: string[]];
const ALL = [0, 1, 2, 3, 4, 5, 6];
const WEEK = [1, 2, 3, 4, 5, 6];
const rows: Row[] = [
  ["Dr. Vivek Deshmukh", "Male", "Internal medicine", 1, 1, "MBBS, MD (Medicine)", 18, 700, ALL, "09:00", "17:00", 20, ["English", "Hindi", "Marathi"]],
  ["Dr. Ayesha Siddiqui", "Female", "Family medicine", 1, 2, "MBBS, DNB (Family Medicine)", 9, 600, ALL, "10:00", "18:00", 20, ["English", "Hindi", "Urdu"]],
  ["Dr. Rajesh Sharma", "Male", "Interventional cardiology", 2, 1, "MBBS, MD, DM (Cardiology)", 21, 1500, ALL, "09:00", "16:00", 30, ["English", "Hindi"]],
  ["Dr. Lakshmi Narayanan", "Female", "Non-invasive cardiology", 2, 2, "MBBS, MD, DNB (Cardiology)", 14, 1200, WEEK, "10:00", "17:00", 30, ["English", "Hindi", "Tamil"]],
  ["Dr. Harpreet Gill", "Male", "Joint replacement", 3, 1, "MBBS, MS (Orthopaedics)", 16, 1100, WEEK, "10:00", "18:00", 30, ["English", "Hindi", "Punjabi"]],
  ["Dr. Nikhil Bhosale", "Male", "Sports injuries", 3, 3, "MBBS, DNB (Orthopaedics)", 8, 900, ALL, "09:00", "15:00", 30, ["English", "Marathi"]],
  ["Dr. Meenakshi Iyer", "Female", "General paediatrics", 4, 1, "MBBS, MD (Paediatrics)", 12, 800, ALL, "09:30", "16:30", 20, ["English", "Hindi", "Tamil"]],
  ["Dr. Tanvi Joshi", "Female", "Newborn care", 4, 2, "MBBS, DCH", 7, 700, WEEK, "11:00", "19:00", 20, ["English", "Hindi", "Gujarati"]],
  ["Dr. Kavita Kulkarni", "Female", "Obstetrics and gynaecology", 5, 1, "MBBS, MS (OBGY)", 19, 1000, WEEK, "09:00", "15:00", 30, ["English", "Marathi"]],
  ["Dr. Shabnam Shaikh", "Female", "Antenatal care", 5, 2, "MBBS, DGO", 11, 900, ALL, "10:00", "17:00", 30, ["English", "Hindi", "Urdu"]],
  ["Dr. Arjun Menon", "Male", "Clinical dermatology", 6, 1, "MBBS, MD (Dermatology)", 10, 850, WEEK, "11:00", "19:00", 20, ["English", "Hindi", "Malayalam"]],
  ["Dr. Sneha Patil", "Female", "Paediatric dermatology", 6, 3, "MBBS, DDVL", 6, 750, ALL, "10:00", "16:00", 20, ["English", "Marathi"]],
  ["Dr. Rohit Banerjee", "Male", "Ear and hearing", 7, 2, "MBBS, MS (ENT)", 13, 800, ALL, "09:00", "16:00", 20, ["English", "Hindi", "Bengali"]],
  ["Dr. Prachi Wagh", "Female", "Nose and sinus", 7, 3, "MBBS, DNB (ENT)", 5, 700, WEEK, "10:00", "17:00", 20, ["English", "Marathi"]],
  ["Dr. Samuel D’Souza", "Male", "Headache and epilepsy", 8, 1, "MBBS, MD, DM (Neurology)", 17, 1600, WEEK, "10:00", "16:00", 30, ["English", "Hindi", "Konkani"]],
];

export function seedDoctors(today: ISODate): Doctor[] {
  return rows.map(([name, gender, specialization, dep, branch, qualification, experience, fee, workingDays, start, end, slotMinutes, languages], i) => ({
    id: `DOC-${i + 1}`,
    name, gender, specialization, qualification, experience, fee, workingDays, start, end, slotMinutes, languages,
    departmentId: `DEP-${dep}`,
    branchId: `BR-${branch}`,
    phone: `+91 90000 20${String(i + 1).padStart(3, "0")}`,
    email: `${name.replace("Dr. ", "").toLowerCase().replace(/[^a-z ]/g, "").replace(" ", ".")}@aarohan.example`,
    status: "Available",
    breakStart: "13:00",
    breakEnd: "14:00",
    leaves:
      i === 10 ? [{ id: "LV-1", from: today, to: addDays(today, 1), reason: "Family function" }]
      : i === 4 ? [{ id: "LV-2", from: addDays(today, 3), to: addDays(today, 5), reason: "Orthopaedics conference" }]
      : i === 14 ? [{ id: "LV-3", from: addDays(today, 7), to: addDays(today, 9), reason: "Personal leave" }]
      : [],
  }));
}

const S = (id: number, name: string, category: Service["category"], dep: number, minutes: number, price: number): Service => ({ id: `SRV-${id}`, name, category, departmentId: `DEP-${dep}`, minutes, price, status: "Active" });
export const services: Service[] = [
  S(1, "General consultation", "Consultation", 1, 20, 600), S(2, "Cardiology consultation", "Consultation", 2, 30, 1200),
  S(3, "ECG", "Diagnostic", 2, 15, 450), S(4, "2D echocardiogram", "Diagnostic", 2, 30, 2400), S(5, "Treadmill test", "Diagnostic", 2, 45, 1800),
  S(6, "X-ray, one view", "Diagnostic", 3, 15, 500), S(7, "MRI, single region", "Diagnostic", 8, 45, 7500), S(8, "EEG", "Diagnostic", 8, 60, 2200),
  S(9, "Antenatal ultrasound", "Diagnostic", 5, 30, 1600), S(10, "Audiometry", "Diagnostic", 7, 30, 700),
  S(11, "Plaster cast", "Procedure", 3, 45, 2500), S(12, "Ear wax removal", "Procedure", 7, 20, 600), S(13, "Skin biopsy", "Procedure", 6, 30, 3200),
  S(14, "Physiotherapy session", "Therapy", 3, 45, 800), S(15, "Vaccination visit", "Procedure", 4, 15, 350),
];

type StaffRow = [string, string, number | null, number, Staff["attendance"], Staff["roster"][number]];
const staffRows: StaffRow[] = [
  ["Meera Nair", "Hospital administrator", null, 1, "Present", "Morning"], ["Sunita Rane", "Branch manager", null, 1, "Present", "Morning"],
  ["Farhan Qureshi", "Branch manager", null, 2, "Present", "Morning"], ["Pallavi Gite", "Branch manager", null, 3, "Present", "Morning"],
  ["Riya Kamble", "Receptionist", null, 1, "Present", "Morning"], ["Aditya Pawar", "Receptionist", null, 2, "Late", "Evening"],
  ["Jyoti More", "Receptionist", null, 3, "Present", "Morning"], ["Anjali Thomas", "Senior nurse", 2, 1, "Present", "Morning"],
  ["Deepak Yadav", "Nurse", 1, 2, "Absent", "Night"], ["Rekha Solanki", "Nurse", 4, 1, "Present", "Evening"],
  ["Imran Khan", "Pharmacist", null, 1, "Present", "Morning"], ["Swati Bhagat", "Pharmacist", null, 2, "On leave", "Evening"],
  ["Prakash Jadhav", "Lab technician", 1, 1, "Present", "Morning"], ["Neelam Gupta", "Billing executive", null, 1, "Present", "Morning"],
  ["Santosh Kale", "Physiotherapist", 3, 3, "Present", "Evening"],
];
export function seedStaff(today: ISODate): Staff[] {
  return staffRows.map(([name, role, dep, branch, attendance, shift], i) => ({
    id: `STF-${String(i + 1).padStart(3, "0")}`,
    name, role, attendance,
    departmentId: dep ? `DEP-${dep}` : undefined,
    branchId: `BR-${branch}`,
    phone: `+91 90000 30${String(i + 1).padStart(3, "0")}`,
    email: `${name.toLowerCase().replace(" ", ".")}@aarohan.example`,
    joinedOn: addDays(today, -(120 + i * 97)),
    status: "Active",
    roster: Array.from({ length: 7 }, (_, d) => (d === (i + 5) % 7 ? "Off" : shift)),
  }));
}

export const AREAS = ["Appointments", "Patients", "Medical information", "Conversations", "AI agents", "Inventory", "Billing", "Staff", "Analytics", "Settings"] as const;
const perms = (levels: string) => Object.fromEntries(AREAS.map((a, i) => [a, levels[i] === "m" ? "manage" : levels[i] === "v" ? "view" : "none"])) as Role["permissions"];
export const roles: Role[] = [
  { id: "ROL-1", name: "Administrator", description: "Runs the hospital group. Can change everything.", members: 1, permissions: perms("mmmmmmmmmm"), locked: true },
  { id: "ROL-2", name: "Branch manager", description: "Runs one branch, without access to medical records.", members: 3, permissions: perms("mm-mvmmmvv") },
  { id: "ROL-3", name: "Doctor", description: "Own schedule and own patients.", members: 15, permissions: perms("vvmv------") },
  { id: "ROL-4", name: "Receptionist", description: "Bookings, registration and patient messages.", members: 3, permissions: perms("mm-mv-v---") },
  { id: "ROL-5", name: "Pharmacist", description: "Stock, suppliers and purchase orders.", members: 2, permissions: perms("-v---m----") },
  { id: "ROL-6", name: "Billing executive", description: "Invoices and payments.", members: 1, permissions: perms("vv----m-v-") },
];

export const integrations: Integration[] = [
  { id: "INT-1", name: "WhatsApp Business", description: "Patient messages, booking and reminders", category: "Messaging", status: "Configuration required" },
  { id: "INT-2", name: "SMS gateway", description: "Reminders for patients without WhatsApp", category: "Messaging", status: "Connected" },
  { id: "INT-3", name: "Email", description: "Invoices and reports by email", category: "Messaging", status: "Connected" },
  { id: "INT-4", name: "Payment gateway", description: "UPI, card and netbanking links on invoices", category: "Payments", status: "Not connected" },
  { id: "INT-5", name: "ABDM health records", description: "Link ABHA numbers and share records with consent", category: "Clinical", status: "Not connected" },
  { id: "INT-6", name: "Lab information system", description: "Reports attached to the patient’s record", category: "Clinical", status: "Configuration required" },
  { id: "INT-7", name: "Accounting export", description: "Daily sales and receipts for your accountant", category: "Finance", status: "Not connected" },
];

export const settings: Settings = {
  hospital: { name: "Aarohan Hospitals", legalName: "Aarohan Healthcare Private Limited", registration: "DEMO-MH-0000", phone: "+91 90000 10000", email: "hello@aarohan.example", website: "https://aarohan.example", address: "14 Riverside Road, Baner, Pune 411045" },
  appointments: { slotMinutes: 20, advanceDays: 30, cancelHours: 4, reminderHours: 24, allowOnline: true, autoConfirm: true },
  hours: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].map((day) => ({ day, open: true, from: "08:00", to: day === "Sunday" ? "14:00" : "21:00" })),
  notifications: {
    newBooking: { app: true, email: false, whatsapp: false }, cancelled: { app: true, email: true, whatsapp: false }, handoff: { app: true, email: false, whatsapp: true },
    approval: { app: true, email: true, whatsapp: false }, agentFailed: { app: true, email: true, whatsapp: false },
    lowStock: { app: true, email: true, whatsapp: false }, expiry: { app: true, email: false, whatsapp: false }, overdue: { app: true, email: true, whatsapp: false },
  },
  whatsapp: { status: "Configuration required", displayName: "Aarohan Hospitals", phone: "+91 90000 10000", businessId: "", phoneNumberId: "", webhookVerified: false, reminders: true },
  ai: { greeting: "Namaste, this is the AI receptionist at Aarohan Hospitals. I can book, move or cancel an appointment. How can I help?", languages: ["English", "Hindi", "Marathi"], tone: "Friendly", handoffAfter: 2, afterHours: true, discloseAi: true },
  billing: { prefix: "INV", dueDays: 7, methods: ["UPI", "Cash", "Card", "Bank transfer"], upiId: "demo@upi.example", footer: "Demo invoice. Not a tax document." },
};
