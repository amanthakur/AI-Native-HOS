import { HOSPITAL_PERMISSIONS, PLATFORM_PERMISSIONS, PORTAL_PERMISSIONS, type Permission } from "./permissions";

/** The ten built-in roles. A custom role starts from one: it keeps that role's sidebar, dashboard and record limits. */
export type BaseRole = "super_admin" | "owner" | "admin" | "doctor" | "receptionist" | "pharmacist" | "accountant" | "nurse" | "store_manager" | "patient";
export type Area = "platform" | "hospital" | "doctor" | "reception" | "pharmacy" | "finance" | "nurse" | "inventory" | "patient";

/** Which records a role sees, on top of its permissions. */
export type RecordScope = "all" | "own-patients" | "assigned-patients" | "medicines" | "supplies" | "self";

export type RoleDefinition = { id: BaseRole; name: string; description: string; area: Area; home: string; scope: RecordScope; permissions: Permission[] };

const except = (...out: Permission[]) => HOSPITAL_PERMISSIONS.filter((p) => !out.includes(p)) as Permission[];

export const ROLES: RoleDefinition[] = [
  { id: "super_admin", name: "SaaS Super Admin", description: "Runs the Hospital OS platform. Cannot see patients.", area: "platform", home: "/platform/dashboard", scope: "all", permissions: PLATFORM_PERMISSIONS.map((p) => p[0]) },
  // Owners run the hospital. Medical records stay with clinical staff unless someone grants them on purpose.
  { id: "owner", name: "Hospital Owner", description: "Full control of their own hospital and its branches.", area: "hospital", home: "/hospital/dashboard", scope: "all", permissions: except("patients.view_medical_history", "patients.record_vitals", "patients.write_notes") },
  { id: "admin", name: "Hospital Administrator", description: "Runs daily operations. No finance or medical records by default.", area: "hospital", home: "/hospital/operations", scope: "all", permissions: except(
    "patients.view_medical_history", "patients.record_vitals", "patients.write_notes", "patients.delete", "billing.view", "billing.create", "billing.edit", "billing.refund", "billing.export", "reports.finance",
    "inventory.create", "inventory.edit", "inventory.manage_stock", "inventory.manage_purchase_orders", "inventory.dispense", "settings.manage", "users.create", "users.edit", "users.assign_roles", "branches.manage",
  ) },
  { id: "doctor", name: "Doctor", description: "Own appointments, own patients and consultation notes.", area: "doctor", home: "/doctor/dashboard", scope: "own-patients", permissions: [
    "dashboard.view", "appointments.view", "appointments.create", "appointments.edit", "appointments.reschedule", "patients.view", "patients.view_medical_history", "patients.record_vitals", "patients.write_notes", "tasks.view", "tasks.manage", "doctors.view", "doctors.manage_schedule",
  ] },
  { id: "receptionist", name: "Receptionist", description: "Bookings, registration, check-in and patient messages.", area: "reception", home: "/reception/dashboard", scope: "all", permissions: [
    "dashboard.view", "appointments.view", "appointments.create", "appointments.edit", "appointments.cancel", "appointments.reschedule", "patients.view", "patients.create", "patients.edit", "patients.check_in", "doctors.view", "conversations.view", "conversations.reply", "ai.view",
  ] },
  { id: "pharmacist", name: "Pharmacist", description: "Medicines, batches, suppliers and pharmacy sales.", area: "pharmacy", home: "/pharmacy/dashboard", scope: "medicines", permissions: [
    "dashboard.view", "inventory.view", "inventory.create", "inventory.edit", "inventory.manage_stock", "inventory.manage_purchase_orders", "inventory.dispense", "reports.export",
  ] },
  { id: "accountant", name: "Accountant", description: "Invoices, payments, refunds and financial reports.", area: "finance", home: "/finance/dashboard", scope: "all", permissions: [
    "dashboard.view", "billing.view", "billing.create", "billing.edit", "billing.export", "reports.view", "reports.finance", "reports.export",
  ] },
  { id: "nurse", name: "Nurse", description: "Assigned patients, check-in, vitals and clinical tasks.", area: "nurse", home: "/nurse/dashboard", scope: "assigned-patients", permissions: [
    "dashboard.view", "appointments.view", "patients.view", "patients.check_in", "patients.view_medical_history", "patients.record_vitals", "tasks.view", "tasks.manage", "conversations.view", "inventory.request",
  ] },
  { id: "store_manager", name: "Inventory Manager", description: "Equipment and supplies outside the pharmacy.", area: "inventory", home: "/inventory/dashboard", scope: "supplies", permissions: [
    "dashboard.view", "inventory.view", "inventory.create", "inventory.edit", "inventory.manage_stock", "inventory.manage_purchase_orders", "reports.export",
  ] },
  { id: "patient", name: "Patient", description: "Own visits, documents, bills and messages.", area: "patient", home: "/patient/dashboard", scope: "self", permissions: PORTAL_PERMISSIONS.map((p) => p[0]) },
];

export const roleOf = (id: BaseRole) => ROLES.find((r) => r.id === id)!;
/** Roles a hospital can give to its people. */
export const HOSPITAL_ROLES = ROLES.filter((r) => r.id !== "super_admin");
