// Every record the app works with. The future API should return these shapes.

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

export type PatientDocument = { id: string; name: string; kind: string; size: number; uploadedOn: ISODate };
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
  notes?: string;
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

export type Task = { id: string; title: string; detail: string; href: string; branchId?: string; done: boolean };

export type Integration = {
  id: string;
  name: string;
  description: string;
  category: "Messaging" | "Payments" | "Clinical" | "Finance";
  status: "Connected" | "Not connected" | "Configuration required";
};

export type AppNotification = { id: string; title: string; body: string; at: ISODateTime; unread: boolean; tone: "neutral" | "warning" | "danger" | "success" | "info"; href: string };

/* ---------- Settings ---------- */

export type Role = { id: string; name: string; description: string; members: number; permissions: Record<string, "none" | "view" | "manage">; locked?: boolean };

export type Settings = {
  hospital: { name: string; legalName: string; registration: string; phone: string; email: string; website: string; address: string };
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

/** Every list the app reads and writes, by name. */
export type Collections = {
  branches: Branch;
  departments: Department;
  doctors: Doctor;
  patients: Patient;
  appointments: Appointment;
  agents: Agent;
  activities: AiActivity;
  conversations: Conversation;
  workflows: Workflow;
  products: Product;
  movements: StockMovement;
  suppliers: Supplier;
  purchaseOrders: PurchaseOrder;
  invoices: Invoice;
  services: Service;
  staff: Staff;
  tasks: Task;
  integrations: Integration;
  notifications: AppNotification;
  roles: Role;
};
export type CollectionName = keyof Collections;
