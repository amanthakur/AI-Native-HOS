import type { Collections, CollectionName } from "@/types";
import type { Permission } from "./permissions";

// What each change needs. Any one of the listed permissions is enough. The mock data layer checks these,
// and a real server must check the same table again.

export type Operation = "create" | "update" | "remove";
type Rule = Permission[] | ((patch: Record<string, unknown>) => Permission[]);
type Rules = { create: Rule; update: Rule; remove: Rule };
const all = (...p: Permission[]): Rules => ({ create: p, update: p, remove: p });

const RULES: { [K in CollectionName]: Rules } = {
  branches: all("branches.manage"),
  departments: all("doctors.edit"),
  doctors: { create: ["doctors.create"], remove: ["doctors.edit"], update: (p) => (Object.keys(p).every((k) => ["leaves", "workingDays", "start", "end", "breakStart", "breakEnd", "slotMinutes", "status"].includes(k)) ? ["doctors.manage_schedule", "doctors.edit"] : ["doctors.edit"]) },
  patients: {
    create: ["patients.create", "appointments.create"], remove: ["patients.delete"],
    update: (p) => ("conditions" in p || "allergies" in p || "medications" in p || "sharedWith" in p ? ["patients.write_notes"] : "documents" in p ? ["patients.edit", "patients.view_medical_history"] : ["patients.edit", "portal.edit_profile"]),
  },
  appointments: {
    create: ["appointments.create", "portal.book"], remove: ["appointments.cancel"],
    update: (p) => (p.status === "Cancelled" ? ["appointments.cancel", "portal.book"] : p.status === "Checked in" ? ["patients.check_in", "appointments.edit"] : "date" in p || "time" in p ? ["appointments.reschedule", "portal.book"] : ["appointments.edit"]),
  },
  agents: all("ai.manage_agents"),
  activities: all("ai.approve_actions"),
  conversations: all("conversations.reply", "portal.message"),
  workflows: all("ai.manage_workflows"),
  products: { create: ["inventory.create"], remove: ["inventory.edit"], update: (p) => (Object.keys(p).every((k) => k === "quantity") ? ["inventory.manage_stock", "inventory.dispense"] : ["inventory.edit"]) },
  movements: all("inventory.manage_stock", "inventory.dispense"),
  suppliers: { create: ["inventory.create"], update: ["inventory.edit"], remove: ["inventory.edit"] },
  purchaseOrders: all("inventory.manage_purchase_orders", "ai.approve_actions"),
  stockRequests: { create: ["inventory.request", "inventory.manage_stock"], update: ["inventory.manage_stock"], remove: ["inventory.manage_stock"] },
  sales: all("inventory.dispense"),
  invoices: { create: ["billing.create"], update: ["billing.edit"], remove: ["billing.edit"] },
  refunds: { create: ["billing.edit"], update: ["billing.refund"], remove: ["billing.refund"] },
  services: all("doctors.edit"),
  staff: { create: ["staff.create"], update: ["staff.edit"], remove: ["staff.edit"] },
  tasks: all("dashboard.view"),
  integrations: all("settings.manage"),
  notifications: all("dashboard.view", "platform.view", "portal.view"),
  roles: all("users.assign_roles"),
  vitals: all("patients.record_vitals"),
  notes: all("patients.write_notes"),
  followUps: all("tasks.manage", "patients.write_notes"),
  clinicalTasks: all("tasks.manage"),
  supportGrants: { create: ["platform.request_support"], update: ["settings.manage", "platform.request_support"], remove: ["settings.manage"] },
  users: { create: ["users.create", "platform.manage_users"], update: ["users.edit", "platform.manage_users"], remove: ["users.edit", "platform.manage_users"] },
  tenants: { create: ["platform.manage_tenants"], update: ["platform.manage_tenants", "platform.manage_subscriptions"], remove: ["platform.manage_tenants"] },
  platformIntegrations: all("platform.manage_system"),
  auditLog: all("platform.manage_system"),
};

export function needed<K extends CollectionName>(name: K, op: Operation, patch: Partial<Collections[K]> = {}): Permission[] {
  const rule = RULES[name][op];
  return typeof rule === "function" ? rule(patch as Record<string, unknown>) : rule;
}
