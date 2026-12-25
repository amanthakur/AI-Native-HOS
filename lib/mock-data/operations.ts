import type { Appointment, Doctor, Invoice, InvoiceItem, ISODate, Patient, PaymentMethod, Product, PurchaseOrder, StockMovement, Supplier } from "@/types";
import { addDays } from "@/lib/utils/dates";

export const suppliers: Supplier[] = [
  { id: "SUP-1", name: "Godavari Medical Agencies", contact: "Kiran Ahire", phone: "+91 90000 60001", email: "orders@godavari.example", city: "Nashik", leadDays: 3, status: "Active" },
  { id: "SUP-2", name: "Deccan Pharma Supply", contact: "Leena Phadke", phone: "+91 90000 60002", email: "sales@deccanpharma.example", city: "Pune", leadDays: 2, status: "Active" },
  { id: "SUP-3", name: "Konkan Surgicals", contact: "Ashwin Prabhu", phone: "+91 90000 60003", email: "desk@konkansurgicals.example", city: "Mumbai", leadDays: 5, status: "Active" },
  { id: "SUP-4", name: "Sinhagad Healthcare", contact: "Mrunal Sathe", phone: "+91 90000 60004", email: "hello@sinhagadhc.example", city: "Pune", leadDays: 4, status: "Inactive" },
];

// name, category, maker, supplier, buys at, sells at, in stock, reorder at, expires in days
type Row = [string, string, string, number, number, number, number, number, number];
const rows: Row[] = [
  ["Paracetamol 650 mg, strip of 15", "Tablet", "Vaidya Labs", 2, 18, 30, 640, 200, 410],
  ["Amoxicillin 500 mg, strip of 10", "Capsule", "Sutra Remedies", 2, 62, 98, 48, 120, 260],
  ["Azithromycin 500 mg, strip of 3", "Tablet", "Sutra Remedies", 2, 58, 92, 210, 80, 35],
  ["Metformin 500 mg, strip of 20", "Tablet", "Vaidya Labs", 1, 28, 46, 380, 150, 540],
  ["Telmisartan 40 mg, strip of 15", "Tablet", "Neelkanth Pharma", 1, 74, 118, 95, 100, 480],
  ["Atorvastatin 10 mg, strip of 15", "Tablet", "Neelkanth Pharma", 1, 68, 112, 260, 90, 620],
  ["Pantoprazole 40 mg, strip of 15", "Tablet", "Vaidya Labs", 2, 52, 88, 0, 120, 390],
  ["Cetirizine 10 mg, strip of 10", "Tablet", "Triveni Biotech", 2, 12, 22, 420, 150, 300],
  ["ORS sachet, orange", "Sachet", "Triveni Biotech", 1, 14, 22, 310, 200, 52],
  ["Salbutamol inhaler, 200 doses", "Inhaler", "Neelkanth Pharma", 1, 98, 152, 34, 40, 330],
  ["Insulin glargine, 3 ml pen", "Injection", "Sutra Remedies", 2, 540, 720, 26, 20, 24],
  ["Ceftriaxone 1 g vial", "Injection", "Sutra Remedies", 2, 38, 64, 145, 60, 210],
  ["Normal saline 500 ml", "IV fluid", "Triveni Biotech", 1, 26, 45, 280, 150, 700],
  ["Ibuprofen syrup 100 ml", "Syrup", "Vaidya Labs", 2, 34, 58, 72, 60, 180],
  ["Vitamin D3 60,000 IU, 4 capsules", "Capsule", "Triveni Biotech", 1, 64, 108, 190, 60, 450],
  ["Surgical gloves, size 7, box of 50", "Consumable", "Konkan Surgicals", 3, 460, 620, 18, 25, 900],
  ["Syringe 5 ml, box of 100", "Consumable", "Konkan Surgicals", 3, 280, 390, 64, 30, 820],
  ["Cotton roll 500 g", "Consumable", "Konkan Surgicals", 3, 110, 165, 41, 30, 1000],
  ["Digital thermometer", "Device", "Konkan Surgicals", 3, 95, 180, 0, 15, 1500],
  ["Crepe bandage 10 cm", "Consumable", "Konkan Surgicals", 3, 48, 85, 120, 50, 950],
  // Added after the others, so earlier records keep pointing at the right product.
  ["Losartan 50 mg, strip of 10", "Tablet", "Neelkanth Pharma", 1, 46, 78, 170, 60, 510],
  ["Levothyroxine 50 mcg, bottle of 100", "Tablet", "Vaidya Labs", 1, 98, 145, 62, 40, 430],
  ["Cough syrup 100 ml, sugar free", "Syrup", "Triveni Biotech", 2, 52, 85, 38, 50, 44],
  ["Ondansetron 4 mg, strip of 10", "Tablet", "Sutra Remedies", 2, 28, 49, 140, 60, 390],
  ["Tetanus toxoid 0.5 ml", "Injection", "Sutra Remedies", 2, 12, 25, 85, 40, 150],
  ["Blood pressure monitor", "Equipment", "Konkan Surgicals", 3, 1450, 1950, 6, 4, 1800],
  ["Wheelchair, folding", "Equipment", "Konkan Surgicals", 3, 5200, 6400, 3, 4, 3600],
  ["Examination couch cover, pack of 50", "Consumable", "Konkan Surgicals", 3, 340, 450, 22, 15, 1100],
];

export const seedProducts = (today: ISODate): Product[] =>
  rows.map(([name, category, manufacturer, supplier, purchasePrice, sellingPrice, quantity, reorderLevel, days], i) => ({
    id: `PRD-${i + 1}`, name, category, manufacturer, purchasePrice, sellingPrice, quantity, reorderLevel,
    sku: `${category.slice(0, 3).toUpperCase()}-${String(1001 + i * 7)}`,
    batch: `DM${String(2400 + i * 13)}`,
    supplierId: `SUP-${supplier}`,
    expiry: addDays(today, days),
  }));

export function seedMovements(now: Date, products: Product[]): StockMovement[] {
  const plan: [number, StockMovement["type"], number, string, string][] = [
    [0, "Out", 6, "Dispensed at counter", "Imran Khan"], [6, "Out", 14, "Dispensed at counter", "Imran Khan"], [1, "Out", 10, "Dispensed at counter", "Swati Bhagat"],
    [12, "Out", 20, "Issued to ward", "Imran Khan"], [3, "In", 200, "Purchase order PO-101", "Imran Khan"], [15, "Out", 4, "Issued to minor OT", "Imran Khan"],
    [18, "Out", 3, "Issued to OPD desks", "Swati Bhagat"], [2, "Adjustment", -2, "Damaged strips", "Imran Khan"], [7, "In", 150, "Purchase order PO-101", "Imran Khan"], [10, "Out", 2, "Dispensed at counter", "Swati Bhagat"],
  ];
  return plan.map(([p, type, quantity, reason, by], i) => ({
    id: `MOV-${i + 1}`, productId: products[p].id, productName: products[p].name, type, quantity: type === "Out" ? -quantity : quantity, reason, by,
    balance: products[p].quantity,
    at: new Date(now.getTime() - (i * 190 + 35) * 60_000).toISOString(),
  }));
}

export function seedPurchaseOrders(today: ISODate, products: Product[]): PurchaseOrder[] {
  const line = (i: number, quantity: number) => ({ productId: products[i].id, name: products[i].name, quantity, price: products[i].purchasePrice });
  return [
    { id: "PO-104", supplierId: "SUP-2", items: [line(1, 200), line(6, 240)], status: "Draft", createdOn: today, expectedOn: addDays(today, 2), createdBy: "Inventory Agent" },
    { id: "PO-103", supplierId: "SUP-3", items: [line(15, 40), line(18, 30)], status: "Ordered", createdOn: addDays(today, -3), expectedOn: addDays(today, 2), createdBy: "Imran Khan" },
    { id: "PO-102", supplierId: "SUP-1", items: [line(4, 150)], status: "Ordered", createdOn: addDays(today, -1), expectedOn: addDays(today, 2), createdBy: "Swati Bhagat" },
    { id: "PO-101", supplierId: "SUP-2", items: [line(3, 200), line(7, 150)], status: "Received", createdOn: addDays(today, -6), expectedOn: addDays(today, -3), createdBy: "Imran Khan" },
  ];
}

const EXTRAS: InvoiceItem[][] = [
  [{ description: "2D echocardiogram", kind: "Service", quantity: 1, rate: 2400 }],
  [],
  [{ description: "MRI, single region", kind: "Service", quantity: 1, rate: 7500 }],
  [{ description: "Medicines", kind: "Pharmacy", quantity: 1, rate: 860 }],
  [{ description: "X-ray, one view", kind: "Service", quantity: 2, rate: 500 }],
  [{ description: "Physiotherapy session", kind: "Service", quantity: 4, rate: 800 }],
  [{ description: "ECG", kind: "Service", quantity: 1, rate: 450 }, { description: "Medicines", kind: "Pharmacy", quantity: 1, rate: 540 }],
];
/** How many days ago each of the 15 invoices was raised, and how much of it is paid. */
const INVOICES: [back: number, paid: 0 | 0.5 | 1, method: PaymentMethod][] = [
  [0, 1, "UPI"], [0, 1, "Card"], [0, 1, "UPI"], [0, 0, "UPI"], [0, 1, "Cash"], [0, 0.5, "UPI"], [0, 1, "UPI"],
  [1, 1, "Card"], [2, 0, "UPI"], [3, 1, "Bank transfer"], [5, 1, "UPI"], [9, 0, "UPI"], [12, 0.5, "Cash"], [16, 0, "UPI"], [20, 1, "Card"],
];

export function seedInvoices(today: ISODate, now: Date, appointments: Appointment[], doctors: Doctor[], patients: Patient[]): Invoice[] {
  const year = Number(today.slice(0, 4));
  const visits = appointments.filter((a) => a.status !== "Cancelled" && a.status !== "No-show").slice(8);
  return INVOICES.map(([back, paid, method], i) => {
    const visit = visits[i];
    const doctor = doctors.find((d) => d.id === visit.doctorId)!;
    // Four of them belong to the demo patient account.
    const patient = [3, 4, 10, 14].includes(i) ? patients[0] : patients.find((p) => p.id === visit.patientId)!;
    const items: InvoiceItem[] = [{ description: `Consultation, ${doctor.name}`, kind: "Consultation", quantity: 1, rate: doctor.fee }, ...EXTRAS[i % EXTRAS.length]];
    const discount = i % 6 === 4 ? 100 : 0;
    const total = items.reduce((t, x) => t + x.quantity * x.rate, 0) - discount;
    const date = addDays(today, -back);
    const at = back === 0 ? new Date(Math.max(new Date(`${today}T00:01:00`).getTime(), now.getTime() - (i + 1) * 26 * 60_000)) : new Date(`${date}T12:30:00`);
    return {
      id: `INV-${year}-${String(215 - i).padStart(4, "0")}`,
      patientId: patient.id, patientName: patient.name, branchId: visit.branchId, date, dueDate: addDays(date, 7), items, discount,
      payments: paid ? [{ id: `PAY-${i + 1}`, at: at.toISOString(), amount: Math.round(total * paid), method, reference: method === "Cash" ? undefined : `DEMO${7001 + i}` }] : [],
    };
  });
}
