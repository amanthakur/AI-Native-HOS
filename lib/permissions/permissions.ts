// Every permission in the product. Screens, buttons and the data layer all check these names, never role names.

export const PERMISSION_GROUPS = [
  { title: "Dashboard", items: [["dashboard.view", "See the dashboard"]] },
  { title: "Appointments", items: [
    ["appointments.view", "See appointments"], ["appointments.create", "Book"], ["appointments.edit", "Edit details and status"], ["appointments.cancel", "Cancel"], ["appointments.reschedule", "Reschedule"],
  ] },
  { title: "Patients", items: [
    ["patients.view", "See the patient directory"], ["patients.create", "Register patients"], ["patients.edit", "Edit contact details"], ["patients.delete", "Delete records"],
    ["patients.check_in", "Check patients in"], ["patients.view_medical_history", "See medical information"], ["patients.record_vitals", "Record vitals"], ["patients.write_notes", "Write consultation notes"],
  ] },
  { title: "Clinical tasks", items: [["tasks.view", "See clinical tasks and follow-ups"], ["tasks.manage", "Complete and add them"]] },
  { title: "Doctors and departments", items: [["doctors.view", "See doctors"], ["doctors.create", "Add doctors"], ["doctors.edit", "Edit doctors and departments"], ["doctors.manage_schedule", "Change hours and leave"]] },
  { title: "Conversations", items: [["conversations.view", "Read patient messages"], ["conversations.reply", "Reply and take over"]] },
  { title: "AI", items: [["ai.view", "See AI activity"], ["ai.manage_agents", "Switch agents on and off"], ["ai.manage_workflows", "Change workflows"], ["ai.approve_actions", "Approve AI actions"]] },
  { title: "Inventory", items: [
    ["inventory.view", "See stock"], ["inventory.create", "Add products and suppliers"], ["inventory.edit", "Edit products and suppliers"], ["inventory.manage_stock", "Change stock"],
    ["inventory.manage_purchase_orders", "Manage purchase orders"], ["inventory.dispense", "Record pharmacy sales"], ["inventory.request", "Request supplies"],
  ] },
  { title: "Billing", items: [["billing.view", "See invoices and payments"], ["billing.create", "Create invoices"], ["billing.edit", "Record payments"], ["billing.refund", "Approve refunds"], ["billing.export", "Export"]] },
  { title: "Staff", items: [["staff.view", "See staff"], ["staff.create", "Add staff"], ["staff.edit", "Edit staff and shifts"]] },
  { title: "Reports", items: [["reports.view", "See reports"], ["reports.finance", "See revenue in reports"], ["reports.export", "Export reports"]] },
  { title: "Settings", items: [["settings.view", "See settings"], ["settings.manage", "Change settings"]] },
  { title: "Users", items: [["users.view", "See users"], ["users.create", "Add and invite users"], ["users.edit", "Edit and deactivate users"], ["users.assign_roles", "Assign roles and permissions"]] },
  { title: "Branches", items: [["branches.view", "See branches"], ["branches.manage", "Add and edit branches"]] },
] as const;

/** Only Hospital OS staff can hold these. A hospital can see that they exist, but can never grant them. */
export const PLATFORM_PERMISSIONS = [
  ["platform.view", "See the platform"], ["platform.manage_tenants", "Onboard, activate and suspend hospitals"], ["platform.manage_subscriptions", "Change subscriptions"],
  ["platform.manage_users", "Manage platform users"], ["platform.manage_system", "Change system settings and integrations"], ["platform.view_audit", "Read the audit log"], ["platform.request_support", "Request support access"],
] as const;

/** The patient portal. A person's own records only, whatever else is true. */
export const PORTAL_PERMISSIONS = [["portal.view", "Use the patient portal"], ["portal.book", "Book and change own visits"], ["portal.message", "Message the hospital"], ["portal.edit_profile", "Edit own contact details"], ["portal.add_reports", "Add own reports"]] as const;

export type HospitalPermission = (typeof PERMISSION_GROUPS)[number]["items"][number][0];
export type Permission = HospitalPermission | (typeof PLATFORM_PERMISSIONS)[number][0] | (typeof PORTAL_PERMISSIONS)[number][0];

export const HOSPITAL_PERMISSIONS = PERMISSION_GROUPS.flatMap((g) => g.items.map((i) => i[0])) as HospitalPermission[];
const isProtected = (p: Permission) => p.startsWith("platform.") || p.startsWith("portal.");
/** Drops anything a hospital is not allowed to hand out. */
export const grantable = (list: Permission[]) => list.filter((p) => !isProtected(p));
export const labelOf = (p: Permission) => [...PERMISSION_GROUPS.flatMap((g) => g.items as readonly (readonly [string, string])[]), ...PLATFORM_PERMISSIONS, ...PORTAL_PERMISSIONS].find((i) => i[0] === p)?.[1] ?? p;
