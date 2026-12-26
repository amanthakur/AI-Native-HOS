// Every record the app works with. The future API should return these shapes.

import type { BaseRole } from "@/lib/permissions/roles";
import type { Permission } from "@/lib/permissions/permissions";
import type { ScreenLink } from "@/lib/routes/registry";

/** "2026-12-25" */
export type ISODate = string;
/** Full timestamp, as from Date.toISOString(). */
export type ISODateTime = string;
/** "14:30", 24 hours. */
export type Time = string;

export type Gender = "Female" | "Male" | "Other";

export type Branch = {
  id: string;
  name: string;
  code: string;
  city: string;
  address: string;
  phone: string;
  email: string;
  beds: number;
  manager: string;
  opensAt: Time;
  closesAt: Time;
  status: "Open" | "Closed";
};

export type Department = {
  id: string;
  name: string;
  description: string;
  defaultFee: number;
  headId?: string;
  status: "Active" | "Inactive";
  /** Words patients use for it. The AI Receptionist routes booking requests with these. */
  keywords: string[];
};

export type Leave = { id: string; from: ISODate; to: ISODate; reason: string };

export type Doctor = {
  id: string;
  name: string;
  gender: Gender;
  specialization: string;
  departmentId: string;
  branchId: string;
  qualification: string;
  experience: number;
  fee: number;
  phone: string;
  email: string;
  languages: string[];
  status: "Available" | "Unavailable";
  /** 0 is Sunday. */
  workingDays: number[];
  start: Time;
  end: Time;
  breakStart: Time;
  breakEnd: Time;
  slotMinutes: number;
  leaves: Leave[];
};

/** The drawn examples a demo file can show. */
export type SampleId = "chest-a" | "chest-b" | "hand" | "knee" | "blood-count" | "lipids" | "thyroid" | "sugar" | "ecg" | "visit-summary" | "referral";
export type PatientDocument = { id: string; name: string; kind: string; size: number; uploadedOn: ISODate; sample?: SampleId;
  /** Who added a file by hand. Reports from the hospital itself have none. */
  from?: "patient" | "staff"; scan?: boolean; lab?: string; testedOn?: ISODate; note?: string;
  /** The first doctor who opened what the patient added. */
  seen?: { by: string; at: ISODateTime };
};
export type Medication = { id: string; name: string; dose: string; since: ISODate };

export type Patient = {
  id: string;
  name: string;
  phone: string;
  email?: string;
  age: number;
  gender: Gender;
  bloodGroup: string;
  address: string;
  city: string;
  branchId: string;
  registeredOn: ISODate;
  registeredVia: "Reception" | "WhatsApp" | "Website";
  emergencyContact: { name: string; relation: string; phone: string };
  conditions: string[];
  allergies: string[];
  medications: Medication[];
  documents: PatientDocument[];
  /** The nurse who looks after this patient, by staff ID. */
  nurseId?: string;
  /** Doctors allowed to open this record without treating the patient. Each grant is audited. */
  sharedWith?: string[];
};

export type AppointmentStatus = "Pending" | "Confirmed" | "Checked in" | "Completed" | "Cancelled" | "No-show";
export type AppointmentType = "In-person" | "Online";
export type BookingSource = "Reception" | "WhatsApp" | "Website" | "AI Agent";

export type Appointment = {
  id: string;
  patientId: string;
  patientName: string;
  phone: string;
  age: number;
  gender: Gender;
  departmentId: string;
  doctorId: string;
  branchId: string;
  date: ISODate;
  time: Time;
  duration: number;
  type: AppointmentType;
  reason: string;
  source: BookingSource;
  status: AppointmentStatus;
  cancelReason?: string;
  checkedInAt?: ISODateTime;
  createdAt: ISODateTime;
};

/* ---------- AI ---------- */

export type AgentStatus = "Active" | "Paused" | "Needs attention";

export type Agent = {
  id: string;
  name: string;
  description: string;
  enabled: boolean;
  /** Why it needs a person. Set, the agent shows "Needs attention". */
  issue?: string;
  completed: number;
  failed: number;
  lastActivityAt: ISODateTime;
  can: string[];
  cannot: string[];
  /** Actions stay in the approval queue until a person says yes. */
  requireApproval: boolean;
};

export type ActivityAction = { label: string; detail?: string; ok: boolean };
export type ApprovalState = "Not required" | "Pending" | "Approved" | "Rejected";

export type AiActivity = {
  id: string;
  agentId: string;
  branchId: string;
  at: ISODateTime;
  title: string;
  channel: "WhatsApp" | "Website" | "System";
  request: string;
  interpretation: string;
  actions: ActivityAction[];
  result: string;
  outcome: "Success" | "Failed" | "Waiting";
  approval: ApprovalState;
  decidedBy?: string;
  /** What approving does to other records. */
  effect?: { kind: "purchase-order"; id: string };
  conversationId?: string;
  appointmentId?: string;
};

export type MessageFrom = "patient" | "ai" | "human" | "note" | "system";
export type DeliveryStatus = "sent" | "delivered" | "read";

export type Message = {
  id: string;
  from: MessageFrom;
  /** The staff member, for "human" and "note". */
  author?: string;
  text: string;
  at: ISODateTime;
  status?: DeliveryStatus;
};

export type ConversationStatus = "Open" | "Pending" | "Resolved" | "Human handoff";

export type Conversation = {
  id: string;
  patientId?: string;
  name: string;
  phone: string;
  branchId: string;
  status: ConversationStatus;
  handler: "ai" | "human";
  assignee?: string;
  handoffReason?: string;
  unread: number;
  appointmentId?: string;
  messages: Message[];
  /** Where the scripted receptionist is in the booking. */
  memory?: BookingMemory;
};

export type BookingMemory = {
  step: "idle" | "department" | "date" | "slot" | "cancel";
  departmentId?: string;
  doctorId?: string;
  date?: ISODate;
  offered?: Time[];
  appointmentId?: string;
  /** The language of the chat so far. */
  lang?: "en" | "hi";
  /** Messages in a row the receptionist did not understand. */
  misses?: number;
  /** Set when the person asked to move this appointment, not book a new one. */
  rescheduleId?: string;
};

export type Workflow = {
  id: string;
  name: string;
  description: string;
  trigger: string;
  steps: string[];
  agentId: string;
  enabled: boolean;
  runs: number;
  lastRunAt?: ISODateTime;
};

/* ---------- Operations ---------- */

export type Product = {
  id: string;
  name: string;
  sku: string;
  category: string;
  batch: string;
  manufacturer: string;
  supplierId: string;
  purchasePrice: number;
  sellingPrice: number;
  quantity: number;
  reorderLevel: number;
  expiry: ISODate;
};

export type StockMovement = {
  id: string;
  productId: string;
  productName: string;
  type: "In" | "Out" | "Adjustment";
  quantity: number;
  balance: number;
  reason: string;
  by: string;
  at: ISODateTime;
};

export type Supplier = { id: string; name: string; contact: string; phone: string; email: string; city: string; leadDays: number; status: "Active" | "Inactive" };

export type PurchaseOrder = {
  id: string;
  supplierId: string;
  items: { productId: string; name: string; quantity: number; price: number }[];
  status: "Draft" | "Ordered" | "Received" | "Cancelled";
  createdOn: ISODate;
  expectedOn: ISODate;
  createdBy: string;
};

export type PaymentMethod = "UPI" | "Cash" | "Card" | "Bank transfer";
export type ChargeKind = "Consultation" | "Service" | "Pharmacy";
export type InvoiceItem = { description: string; kind: ChargeKind; quantity: number; rate: number };
export type Payment = { id: string; at: ISODateTime; amount: number; method: PaymentMethod; reference?: string };

export type Invoice = {
  id: string;
  patientId: string;
  patientName: string;
  branchId: string;
  date: ISODate;
  dueDate: ISODate;
  items: InvoiceItem[];
  discount: number;
  /** Money given back. It lowers the invoice total. */
  credits?: number;
  payments: Payment[];
};

export type Service = {
  id: string;
  name: string;
  category: "Consultation" | "Diagnostic" | "Procedure" | "Therapy";
  departmentId: string;
  minutes: number;
  price: number;
  status: "Active" | "Inactive";
};

export type Shift = "Morning" | "Evening" | "Night" | "Off";
export type Attendance = "Present" | "Late" | "Absent" | "On leave";

export type Staff = {
  id: string;
  name: string;
  role: string;
  departmentId?: string;
  branchId: string;
  phone: string;
  email: string;
  joinedOn: ISODate;
  status: "Active" | "Inactive";
  attendance: Attendance;
  /** Monday first. */
  roster: Shift[];
};

export type Task = { id: string; title: string; detail: string; link: ScreenLink; branchId?: string; done: boolean };

export type Integration = {
  id: string;
  name: string;
  description: string;
  category: "Messaging" | "Payments" | "Clinical" | "Finance";
  status: "Connected" | "Not connected" | "Configuration required";
};

export type AppNotification = { id: string; title: string; body: string; at: ISODateTime; unread: boolean; tone: "neutral" | "warning" | "danger" | "success" | "info"; link: ScreenLink };

/* ---------- Settings ---------- */

/** A role a hospital made for itself. The ten built-in roles are in lib/permissions/roles.ts. */
export type CustomRole = { id: string; name: string; description: string; base: BaseRole; permissions: Permission[] };

export type Settings = {
  hospital: { name: string; legalName: string; registration: string; phone: string; email: string; website: string; address: string;
    /** A small picture as a data address. Undefined: never chosen. Empty: removed. */ logo?: string };
  appointments: { slotMinutes: number; advanceDays: number; cancelHours: number; reminderHours: number; allowOnline: boolean; autoConfirm: boolean };
  hours: { day: string; open: boolean; from: Time; to: Time }[];
  notifications: Record<string, Record<string, boolean>>;
  whatsapp: { status: "Connected" | "Not connected" | "Configuration required"; displayName: string; phone: string; businessId: string; phoneNumberId: string; webhookVerified: boolean; reminders: boolean };
  ai: { greeting: string; languages: string[]; tone: "Formal" | "Friendly"; handoffAfter: number; afterHours: boolean };
  billing: { prefix: string; dueDays: number; methods: PaymentMethod[]; upiId: string; footer: string };
};

/** One day of one branch, for charts. */
export type DailyStat = {
  date: ISODate;
  branchId: string;
  booked: number;
  completed: number;
  pending: number;
  cancelled: number;
  noShow: number;
  aiBooked: number;
  aiEnquiries: number;
  conversations: number;
  revenue: number;
  byDepartment: Record<string, number>;
};

/* ---------- Clinical ---------- */

export type Vitals = { id: string; patientId: string; appointmentId?: string; at: ISODateTime; by: string; systolic: number; diastolic: number; pulse: number; temperature: number; spo2: number; weight?: number };
export type ConsultationNote = { id: string; patientId: string; doctorId: string; appointmentId?: string; at: ISODateTime; text: string; medicines: { name: string; dose: string; days: number }[]; followUpOn?: ISODate };
export type FollowUp = { id: string; patientId: string; doctorId: string; dueOn: ISODate; reason: string; status: "Pending" | "Booked" | "Done" };
export type ClinicalTask = { id: string; title: string; patientId: string; /** Staff ID of a nurse, or a doctor's ID. */ assigneeId: string; dueAt: ISODateTime; priority: "Normal" | "Urgent"; done: boolean; createdBy: string };

/* ---------- Money and supplies ---------- */

export type Refund = { id: string; invoiceId: string; patientName: string; branchId: string; amount: number; reason: string; method: PaymentMethod; requestedBy: string; at: ISODateTime; status: "Requested" | "Approved" | "Rejected"; decidedBy?: string };
export type PharmacySale = { id: string; productId: string; productName: string; quantity: number; amount: number; method: PaymentMethod; by: string; at: ISODateTime };
export type StockRequest = { id: string; productId: string; productName: string; quantity: number; department: string; requestedBy: string; at: ISODateTime; status: "Pending" | "Issued" | "Rejected" };

/* ---------- People, hospitals and the platform ---------- */

export type AccountStatus = "Active" | "Invited" | "Inactive";
export type AppUser = {
  id: string;
  name: string;
  email: string;
  phone: string;
  roleId: BaseRole;
  /** A hospital's own role, which replaces the permissions of roleId. */
  customRoleId?: string;
  /** Permissions on top of the role. */
  extraPermissions: Permission[];
  /** Empty for platform staff. */
  hospitalIds: string[];
  branchIds: string[];
  departmentId?: string;
  doctorId?: string;
  staffId?: string;
  patientId?: string;
  status: AccountStatus;
  mustReset?: boolean;
  /** How the app greets them. */
  callMe?: string;
  /** A small picture, as a data address. In this demo it stays in the browser. */
  photo?: string;
  logins: { at: ISODateTime; device: string; ok: boolean }[];
};

export type PlanName = "Clinic" | "Hospital" | "Enterprise";
export type TenantStage = "Applied" | "Documents" | "Setup" | "Training" | "Live";
export type Tenant = {
  id: string; name: string; city: string; kind: "Clinic" | "Hospital" | "Hospital group";
  status: "Active" | "Trial" | "Onboarding" | "Suspended"; stage: TenantStage; plan: PlanName; mrr: number;
  branches: number; users: number; contact: string; email: string; joinedOn: ISODate; renewsOn: ISODate;
  /** This month. */ aiTasks: number; messages: number; apiCalls: number;
};
export type AuditEntry = { id: string; at: ISODateTime; actor: string; role: string; action: string; target: string; hospitalId?: string; kind: "Sign-in" | "Access" | "Users" | "Hospitals" | "Settings" | "Finance" | "Support" };
export type SupportGrant = { id: string; hospitalId: string; reason: string; hours: number; requestedBy: string; at: ISODateTime; status: "Requested" | "Active" | "Rejected" | "Ended"; decidedBy?: string; expiresAt?: ISODateTime };
export type PlatformIntegration = { id: string; name: string; description: string; status: Integration["status"]; hospitals: number };
export type PlatformSettings = { trialDays: number; sessionMinutes: number; requireOtp: boolean; supportMaxHours: number; maintenance: boolean; notice: string; signups: boolean };

/** A record that belongs to one hospital. Lists are always filtered by it. */
export type Owned<T> = T & { hospitalId: string };

/** Lists that belong to a hospital, by name. */
export type TenantCollections = {
  branches: Branch; departments: Department; doctors: Doctor; patients: Patient; appointments: Appointment; agents: Agent; activities: AiActivity; conversations: Conversation; workflows: Workflow;
  products: Product; movements: StockMovement; suppliers: Supplier; purchaseOrders: PurchaseOrder; invoices: Invoice; services: Service; staff: Staff; tasks: Task; integrations: Integration;
  notifications: AppNotification; roles: CustomRole; vitals: Vitals; notes: ConsultationNote; followUps: FollowUp; clinicalTasks: ClinicalTask; refunds: Refund; sales: PharmacySale; stockRequests: StockRequest; supportGrants: SupportGrant;
};
/** Lists that belong to the platform. */
export type PlatformCollections = { users: AppUser; tenants: Tenant; auditLog: AuditEntry; platformIntegrations: PlatformIntegration };

export type TenantName = keyof TenantCollections;
export type Collections = { [K in TenantName]: Owned<TenantCollections[K]> } & PlatformCollections;
export type CollectionName = keyof Collections;
