import { REPORT_KINDS } from "@/lib/report-kinds";
import { z } from "zod";

// The rules for every form. The same schemas can guard the API later.

export const required = (what: string) => z.string({ error: `Enter ${what}.` }).trim().min(1, `Enter ${what}.`);
export const choose = (what: string) => z.string({ error: `Choose ${what}.` }).min(1, `Choose ${what}.`);
export const phone = z.string().regex(/^\+91 \d{5} \d{5}$/, "Enter a 10-digit mobile number.");
export const optionalPhone = z.union([z.literal(""), phone]);
export const email = z.string().trim().regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Enter an email address, like name@hospital.in.");
export const optionalEmail = z.union([z.literal(""), email]);
export const whole = (what: string, min = 0, max = 10_000_000) =>
  z.number({ error: `Enter ${what} as a number.` }).int(`Use a whole number for ${what}.`).min(min, `The lowest is ${min}.`).max(max, `The highest is ${max.toLocaleString("en-IN")}.`);
export const date = z.string({ error: "Choose a date." }).regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date.");
export const time = z.string({ error: "Choose a time." }).regex(/^\d{2}:\d{2}$/, "Choose a time.");
const gender = z.enum(["Female", "Male", "Other"], { error: "Choose a gender." });
const activeState = z.enum(["Active", "Inactive"]);

export const appointmentSchema = z.object({
  patientId: z.string().optional(),
  patientName: required("the patient’s name"),
  phone,
  age: whole("the age", 0, 120),
  gender,
  departmentId: choose("a department"),
  doctorId: choose("a doctor"),
  date,
  time: z.string({ error: "Choose a time slot." }).min(1, "Choose a time slot."),
  type: z.enum(["In-person", "Online"]),
  reason: required("the reason for the visit"),
  source: z.enum(["Reception", "WhatsApp", "Website", "AI Agent"]),
  status: z.enum(["Pending", "Confirmed", "Checked in", "Completed", "Cancelled", "No-show"]),
});

export const patientSchema = z.object({
  name: required("the patient’s name"),
  phone,
  email: optionalEmail,
  age: whole("the age", 0, 120),
  gender,
  bloodGroup: z.string(),
  address: z.string(),
  city: required("the city"),
  branchId: choose("a branch"),
  registeredVia: z.enum(["Reception", "WhatsApp", "Website"]),
  contactName: z.string(),
  contactRelation: z.string(),
  contactPhone: optionalPhone,
});

export const medicalSchema = z.object({
  conditions: z.array(z.string()),
  allergies: z.array(z.string()),
  medications: z.array(z.object({ id: z.string(), name: required("the medicine"), dose: required("how it is taken"), since: date })),
});

const hours = {
  workingDays: z.array(z.string()).min(1, "Choose at least one day."),
  start: time, end: time, breakStart: time, breakEnd: time,
  slotMinutes: z.string(),
};
type Hours = { start: string; end: string; breakStart: string; breakEnd: string };
const dayRuns = [(h: Hours) => h.start < h.end, { path: ["end"], message: "The day must end after it starts." }] as const;
const breakRuns = [(h: Hours) => h.breakStart <= h.breakEnd, { path: ["breakEnd"], message: "The break must end after it starts." }] as const;
const mutable = <T extends { path: readonly string[]; message: string }>(o: T) => ({ path: [...o.path], message: o.message });

export const availabilitySchema = z.object(hours).refine(dayRuns[0], mutable(dayRuns[1])).refine(breakRuns[0], mutable(breakRuns[1]));
export const doctorSchema = z
  .object({
    name: required("the doctor’s name"),
    gender,
    specialization: required("the specialization"),
    departmentId: choose("a department"),
    branchId: choose("a branch"),
    qualification: required("the qualification"),
    experience: whole("the years of experience", 0, 60),
    fee: whole("the fee", 0, 100_000),
    phone,
    email,
    status: z.enum(["Available", "Unavailable"]),
    ...hours,
  })
  .refine(dayRuns[0], mutable(dayRuns[1]))
  .refine(breakRuns[0], mutable(breakRuns[1]));

export const leaveSchema = z.object({ from: date, to: date, reason: required("a reason") }).refine((l) => l.from <= l.to, { path: ["to"], message: "The last day is before the first day." });

export const departmentSchema = z.object({ name: required("a name"), description: required("a short description"), defaultFee: whole("the fee", 0, 100_000), headId: z.string(), status: activeState });

export const branchSchema = z.object({
  name: required("a name"), code: z.string().trim().regex(/^[A-Za-z]{3}$/, "Use three letters."), city: required("the city"), address: required("the address"), phone, email,
  beds: whole("the number of beds", 0, 5000), manager: required("the manager’s name"), opensAt: time, closesAt: time, status: z.enum(["Open", "Closed"]),
});

export const productSchema = z
  .object({
    name: required("the product name"), sku: required("the SKU"), category: choose("a category"), batch: required("the batch number"), manufacturer: required("the manufacturer"), supplierId: choose("a supplier"),
    purchasePrice: whole("the purchase price"), sellingPrice: whole("the selling price"), quantity: whole("the quantity"), reorderLevel: whole("the reorder level"), expiry: date,
  })
  .refine((p) => p.sellingPrice >= p.purchasePrice, { path: ["sellingPrice"], message: "This is below the purchase price." });

export const stockSchema = z.object({ type: z.enum(["In", "Out", "Adjustment"]), quantity: whole("the quantity", -100_000, 100_000).refine((n) => n !== 0, "Enter a quantity."), reason: required("a reason") });
export const supplierSchema = z.object({ name: required("a name"), contact: required("a contact person"), phone, email, city: required("the city"), leadDays: whole("the delivery time", 0, 90), status: activeState });
export const orderSchema = z.object({ supplierId: choose("a supplier"), expectedOn: date, items: z.array(z.object({ productId: choose("a product"), quantity: whole("the quantity", 1) })).min(1, "Add at least one product.") });

export const serviceSchema = z.object({ name: required("a name"), category: z.enum(["Consultation", "Diagnostic", "Procedure", "Therapy"]), departmentId: choose("a department"), minutes: whole("the length", 5, 600), price: whole("the price"), status: activeState });

export const staffSchema = z.object({
  name: required("a name"), role: choose("a role"), departmentId: z.string(), branchId: choose("a branch"), phone, email, joinedOn: date, status: activeState, shift: z.enum(["Morning", "Evening", "Night"]),
});

export const invoiceSchema = z.object({
  patientId: choose("a patient"),
  dueDate: date,
  items: z.array(z.object({ description: required("a description"), kind: z.enum(["Consultation", "Service", "Pharmacy"]), quantity: whole("the quantity", 1), rate: whole("the rate") })).min(1, "Add at least one charge."),
  discount: whole("the discount"),
});
export const paymentSchema = z.object({ amount: whole("the amount", 1), method: z.enum(["UPI", "Cash", "Card", "Bank transfer"]), reference: z.string() });

export const workflowSchema = z.object({ name: required("a name"), description: required("a short description"), trigger: choose("a trigger"), agentId: choose("an agent"), steps: z.array(z.object({ text: required("the step") })).min(1, "Add at least one step.") });

const identity = z.string().trim().refine((v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) || /^(\+?91)?[\s-]*\d{5}[\s-]*\d{5}$/.test(v), "Enter an email address or a 10-digit mobile number.");
export const loginSchema = z.object({ identity, password: z.string().min(1, "Enter your password.") });
export const otpSchema = z.object({ identity });
export const newPasswordSchema = z.object({ password: z.string().min(10, "Use at least 10 characters."), again: z.string() }).refine((v) => v.password === v.again, { path: ["again"], message: "The two passwords are different." });

export const vitalsSchema = z.object({
  systolic: whole("the upper pressure", 50, 260), diastolic: whole("the lower pressure", 30, 160), pulse: whole("the pulse", 25, 240),
  temperature: z.number({ error: "Enter the temperature as a number." }).min(30, "The lowest is 30.").max(44, "The highest is 44."), spo2: whole("the oxygen level", 50, 100), weight: whole("the weight", 1, 300).optional(),
}).refine((v) => v.diastolic < v.systolic, { path: ["diastolic"], message: "This must be below the upper pressure." });
export const noteSchema = z.object({ text: required("the note"), medicines: z.array(z.object({ name: required("the medicine"), dose: required("how to take it"), days: whole("the days", 1, 365) })), followUpOn: z.string(), followUpFor: z.string() });
export const clinicalTaskSchema = z.object({ title: required("the task"), patientId: choose("a patient"), assigneeId: choose("a person"), dueOn: date, dueAt: time, priority: z.enum(["Normal", "Urgent"]) });
export const followUpSchema = z.object({ patientId: choose("a patient"), dueOn: date, reason: required("a reason") });
export const refundSchema = z.object({ amount: whole("the amount", 1), method: z.enum(["UPI", "Cash", "Card", "Bank transfer"]), reason: required("a reason") });
export const saleSchema = z.object({ productId: choose("a medicine"), quantity: whole("the quantity", 1, 10_000), method: z.enum(["UPI", "Cash", "Card", "Bank transfer"]) });
export const stockRequestSchema = z.object({ productId: choose("a product"), quantity: whole("the quantity", 1, 10_000), department: choose("a department") });
export const tenantSchema = z.object({ name: required("the hospital’s name"), city: required("the city"), kind: z.enum(["Clinic", "Hospital", "Hospital group"]), plan: z.enum(["Clinic", "Hospital", "Enterprise"]), contact: required("the owner’s name"), email, phone });
export const supportSchema = z.object({ reason: required("a reason"), hours: z.string() });
export const profileSchema = z.object({ phone, email: optionalEmail, address: z.string(), city: required("the city"), contactName: z.string(), contactRelation: z.string(), contactPhone: optionalPhone });
export const accountSchema = z.object({ callMe: z.string().trim().max(24, "Use 24 letters or fewer."), phone });
export const reportSchema = z.object({ files: z.array(z.custom<File>()).min(1, "Choose a file first."), kind: z.enum(REPORT_KINDS), lab: z.string().trim().max(80, "Use 80 letters or fewer."), testedOn: z.string(), note: z.string().trim().max(300, "Use 300 letters or fewer.") });
export const portalBookingSchema = z.object({ departmentId: choose("a department"), doctorId: choose("a doctor"), date, time: z.string().min(1, "Choose a time slot."), reason: required("the reason for the visit") });
export const userSchema = z.object({ name: required("the name"), email, phone, roleId: choose("a role"), hospitalId: z.string(), branchIds: z.array(z.string()), departmentId: z.string(), doctorId: z.string(), staffId: z.string(), patientId: z.string(), extra: z.array(z.string()) });
export const roleSchema = z.object({ name: required("a name"), description: required("what the role is for"), base: z.string() });
