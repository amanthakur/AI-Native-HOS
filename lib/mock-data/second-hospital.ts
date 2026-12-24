import type { Agent, Appointment, Conversation, Doctor, Invoice, ISODate, Patient, Product, Settings, Staff } from "@/types";
import { addDays, financialYear } from "@/lib/utils/dates";
import { settings } from "./hospital";

// A small clinic with the same owner. It proves that records stay with their own hospital.

export const branch = { id: "BR-N1", name: "Nirvaah Kolhapur", code: "KOP", city: "Kolhapur", address: "3 Lake View Road, Kolhapur 416001", phone: "+91 90000 80001", email: "hello@nirvaah.example", beds: 6, manager: "Snehal Powar", opensAt: "09:00", closesAt: "19:00", status: "Open" as const };
export const departments = [
  { id: "DEP-N1", name: "General Medicine", description: "Everyday care", defaultFee: 400, headId: "DOC-N1", status: "Active" as const, keywords: ["general", "physician", "gp", "medicine", "checkup"] },
  { id: "DEP-N2", name: "Paediatrics", description: "Children and vaccinations", defaultFee: 450, headId: "DOC-N2", status: "Active" as const, keywords: ["child", "paed", "pediatric", "vaccin", "baby"] },
];
export const clinicSettings: Settings = { ...settings, hospital: { ...settings.hospital, name: "Nirvaah Clinic", legalName: "Nirvaah Healthcare LLP", address: branch.address, email: branch.email, phone: branch.phone }, ai: { ...settings.ai, greeting: "Namaste, this is the AI receptionist at Nirvaah Clinic. How can I help?" }, billing: { ...settings.billing, prefix: "NRV" } };

export const doctors: Doctor[] = (["Dr. Aniket Shinde", "Dr. Manali Jadhav", "Dr. Omkar Raut"] as const).map((name, i) => ({
  id: `DOC-N${i + 1}`, name, gender: i === 1 ? "Female" : "Male", specialization: i === 1 ? "General paediatrics" : "Family medicine", departmentId: i === 1 ? "DEP-N2" : "DEP-N1", branchId: branch.id, qualification: "MBBS, DNB", experience: 6 + i * 3, fee: 400 + i * 50,
  phone: `+91 90000 8100${i + 1}`, email: `doctor${i + 1}@nirvaah.example`, languages: ["Marathi", "Hindi", "English"], status: "Available", workingDays: [0, 1, 2, 3, 4, 5, 6], start: "10:00", end: "17:00", breakStart: "13:00", breakEnd: "14:00", slotMinutes: 20, leaves: [],
}));

const NAMES = ["Sayali Patil", "Amol Kadam", "Rutuja More", "Vaibhav Sawant", "Komal Bhosale", "Nilesh Mane", "Shraddha Ghatge", "Akash Desai", "Supriya Chougule", "Tushar Yadav"];
export const patients = (today: ISODate): Patient[] =>
  NAMES.map((name, i) => ({ id: `PT-N${i + 1}`, name, phone: `+91 90000 8200${i}`, age: i === 3 ? 7 : 24 + i * 5, gender: i % 2 ? "Male" : "Female", bloodGroup: "B+", address: "Rajarampuri", city: "Kolhapur", branchId: branch.id, registeredOn: addDays(today, -i * 11), registeredVia: "Reception", emergencyContact: { name: "", relation: "", phone: "" }, conditions: [], allergies: [], medications: [], documents: [] }));

export function appointments(today: ISODate, now: Date): Appointment[] {
  const people = patients(today);
  return people.slice(0, 7).map((p, i) => {
    const d = doctors[p.age < 16 ? 1 : i % 2 ? 2 : 0];
    return { id: `HOS-${financialYear(today)}-N${i + 1}`, patientId: p.id, patientName: p.name, phone: p.phone, age: p.age, gender: p.gender, departmentId: d.departmentId, doctorId: d.id, branchId: branch.id, date: addDays(today, i < 4 ? 0 : 1), time: ["10:00", "10:20", "11:00", "11:40", "10:00", "12:00", "14:20"][i], duration: 20, type: "In-person", reason: "General check", source: i % 2 ? "WhatsApp" : "AI Agent", status: i === 5 ? "Pending" : "Confirmed", createdAt: now.toISOString() };
  });
}

export const staff = (today: ISODate): Staff[] => ["Snehal Powar", "Ganesh Lohar"].map((name, i) => ({ id: `STF-N${i + 1}`, name, role: i ? "Receptionist" : "Branch manager", branchId: branch.id, phone: `+91 90000 8300${i}`, email: `staff${i + 1}@nirvaah.example`, joinedOn: addDays(today, -300), status: "Active", attendance: "Present", roster: ["Morning", "Morning", "Morning", "Morning", "Morning", "Morning", "Off"] }));

export const products = (today: ISODate): Product[] => ([["Paracetamol 650 mg, strip of 15", "Tablet", 120, 40], ["ORS sachet, orange", "Sachet", 18, 30], ["Surgical gloves, size 7, box of 50", "Consumable", 9, 5]] as const).map(([name, category, quantity, reorderLevel], i) => ({ id: `PRD-N${i + 1}`, name, category, quantity, reorderLevel, sku: `NRV-${i + 1}`, batch: `NV${100 + i}`, manufacturer: "Vaidya Labs", supplierId: "", purchasePrice: 20, sellingPrice: 32, expiry: addDays(today, 200 + i * 90) }));

export const invoices = (today: ISODate, now: Date): Invoice[] => patients(today).slice(0, 3).map((p, i) => ({ id: `NRV-${today.slice(0, 4)}-000${i + 1}`, patientId: p.id, patientName: p.name, branchId: branch.id, date: today, dueDate: addDays(today, 7), discount: 0, items: [{ description: "Consultation", kind: "Consultation", quantity: 1, rate: 400 }], payments: i ? [{ id: `PAY-N${i}`, at: now.toISOString(), amount: 400, method: "UPI" }] : [] }));

export const agents = (seeded: Agent[]): Agent[] => seeded.map((a) => ({ ...a, id: `${a.id}-N`, completed: Math.round(a.completed / 6), failed: 0, issue: undefined }));
export const conversations = (today: ISODate, now: Date): Conversation[] => patients(today).slice(7, 9).map((p, i) => ({ id: `CON-N${i + 1}`, patientId: p.id, name: p.name, phone: p.phone, branchId: branch.id, status: "Open", handler: "ai", unread: 0, messages: [{ id: `MSG-N${i}-1`, from: "patient", text: "What are your timings?", at: now.toISOString() }, { id: `MSG-N${i}-2`, from: "ai", text: "Nirvaah Kolhapur is open from 9:00 AM to 7:00 PM.", at: now.toISOString(), status: "read" }], memory: { step: "idle" } }));
