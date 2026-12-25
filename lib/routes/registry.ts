import type { IconSource } from "neev";
import { agents, bed, building, calendarDays, calendarPlus, chatSpark, chats, clipboardCheck, clipboardList, gauge, heartPulse, history, idCard, invoice, listChecks, pill, stethoscope, team, truck, userCheck, wallet, workflow } from "@/components/layout/nav-icons";
import type { Area, BaseRole } from "@/lib/permissions/roles";
import type { Permission } from "@/lib/permissions/permissions";

// One place that says which screens exist, where they live and who may open them. The sidebars, the
// route guard, the search box and the page files are all made from it.

export type ScreenId =
  | "ask"
  | "platform-dashboard" | "tenants" | "subscriptions" | "platform-users" | "ai-usage" | "platform-integrations" | "platform-analytics" | "audit" | "platform-settings"
  | "owner-dashboard" | "operations-dashboard" | "command-centre" | "agents" | "agent" | "receptionist" | "conversations" | "workflows"
  | "appointments" | "calendar" | "patients" | "patient-profile" | "doctors" | "doctor-profile" | "departments" | "staff" | "billing" | "services" | "stock" | "analytics" | "users" | "settings"
  | "doctor-dashboard" | "my-availability" | "my-doctor-profile" | "clinical-tasks" | "follow-ups"
  | "reception-dashboard" | "doctor-availability"
  | "pharmacy-dashboard" | "products" | "batches" | "movements" | "suppliers" | "purchase-orders" | "stock-reports"
  | "finance-dashboard" | "invoices" | "payments" | "refunds" | "outstanding" | "finance-reports"
  | "nurse-dashboard" | "check-in" | "vitals"
  | "store-dashboard" | "stock-levels"
  | "portal-dashboard" | "portal-book" | "portal-appointments" | "portal-documents" | "portal-bills" | "portal-messages" | "portal-profile" | "my-profile";

/** A link to a screen. The address depends on the area of the person who opens it. */
export type ScreenLink = { screen: ScreenId; params?: Record<string, string> };

export type Route = {
  /** The part of the address after the area: "patients/profile" in /doctor/patients/profile. */
  path: string;
  screen: ScreenId;
  title: string;
  /** For the sidebar, where the full title does not fit. */
  short?: string;
  permission: Permission;
  /** Only these roles, for dashboards that belong to one role. */
  only?: BaseRole[];
  /** The person's own page. Everyone in the area may open it, whatever their role allows. */
  own?: boolean;
  /** In the sidebar when set. */
  icon?: IconSource;
  count?: "handoffs" | "approvals" | "stock" | "refunds" | "requests";
};
export type RouteGroup = { title: string; routes: Route[] };

export type SettingsId = "hospital" | "branches" | "departments" | "appointments" | "hours" | "notifications" | "roles" | "whatsapp" | "ai" | "billing" | "integrations" | "support";
export const SETTINGS_PAGES: { id: SettingsId; label: string }[] = [
  { id: "hospital", label: "Hospital profile" }, { id: "branches", label: "Branches" }, { id: "departments", label: "Departments" }, { id: "appointments", label: "Appointments" },
  { id: "hours", label: "Working hours" }, { id: "notifications", label: "Notifications" }, { id: "roles", label: "Roles and permissions" }, { id: "whatsapp", label: "WhatsApp" },
  { id: "ai", label: "AI agents" }, { id: "billing", label: "Billing" }, { id: "integrations", label: "Integrations" }, { id: "support", label: "Support access" },
];

const r = (path: string, screen: ScreenId, title: string, permission: Permission, icon?: IconSource, more?: Partial<Route>): Route => ({ path, screen, title, permission, icon, ...more });

/** Opened from the picture in the top bar, so it is not in the sidebar. */
const own = (permission: Permission = "dashboard.view") => r("profile", "my-profile", "My Profile", permission, undefined, { own: true });

export const AREAS: Record<Area, RouteGroup[]> = {
  platform: [
    { title: "Platform", routes: [
      r("ask", "ask", "Ask", "platform.view", chatSpark),
      r("dashboard", "platform-dashboard", "Platform Dashboard", "platform.view", "grid"), r("hospitals", "tenants", "Hospitals", "platform.view", building), r("subscriptions", "subscriptions", "Subscriptions", "platform.view", "credit"),
      r("users", "platform-users", "Platform Users", "platform.manage_users", "users"),
    ] },
    { title: "Operations", routes: [r("ai-usage", "ai-usage", "AI Usage", "platform.view", "spark"), r("integrations", "platform-integrations", "Integrations", "platform.view", "plug"), r("analytics", "platform-analytics", "Platform Analytics", "platform.view", "chart")] },
    { title: "Control", routes: [r("audit", "audit", "Audit Logs", "platform.view_audit", history), r("settings", "platform-settings", "System Settings", "platform.manage_system", "settings"), own("platform.view")] },
  ],
  hospital: [
    { title: "Home", routes: [
      r("ask", "ask", "Ask", "dashboard.view", chatSpark),
      r("dashboard", "owner-dashboard", "Overview", "dashboard.view", "grid", { only: ["owner"] }), r("operations", "operations-dashboard", "Overview", "dashboard.view", "grid", { only: ["admin"] }),
      r("ai-command-centre", "command-centre", "AI Command Centre", "ai.view", gauge, { count: "approvals", short: "Command Centre" }),
    ] },
    { title: "Patient Operations", routes: [
      r("appointments", "appointments", "Appointments", "appointments.view", clipboardList), r("calendar", "calendar", "Calendar", "appointments.view", calendarDays), r("patients", "patients", "Patients", "patients.view", "users"),
      r("patients/profile", "patient-profile", "Patient profile", "patients.view"), r("doctors", "doctors", "Doctors", "doctors.view", stethoscope), r("doctors/profile", "doctor-profile", "Doctor profile", "doctors.view"), r("departments", "departments", "Departments", "doctors.view", bed),
    ] },
    { title: "AI Workforce", routes: [
      r("ai-receptionist", "receptionist", "AI Receptionist", "ai.view", "spark"), r("ai-agents", "agents", "AI Agents", "ai.view", agents), r("ai-agents/profile", "agent", "Agent details", "ai.view"),
      r("conversations", "conversations", "Conversations", "conversations.view", chats, { count: "handoffs" }), r("workflows", "workflows", "Automation Workflows", "ai.view", workflow, { short: "Workflows" }),
    ] },
    { title: "Hospital Operations", routes: [
      r("inventory", "stock", "Pharmacy & Inventory", "inventory.view", pill, { count: "stock", short: "Inventory" }), r("staff", "staff", "Staff", "staff.view", team), r("billing", "billing", "Billing", "billing.view", "rupee", { count: "refunds" }), r("services", "services", "Services & Procedures", "doctors.view", invoice, { short: "Services" }),
    ] },
    { title: "Insights", routes: [r("analytics", "analytics", "Analytics", "reports.view", "chart")] },
    { title: "Administration", routes: [
      r("users", "users", "User Management", "users.view", idCard), r("settings/branches", "settings", "Branch Management", "branches.view", building), r("settings", "settings", "Settings", "settings.view", "settings"),
      ...SETTINGS_PAGES.filter((p) => p.id !== "branches").map((p) => r(`settings/${p.id}`, "settings", p.label, "settings.view")),
      own(),
    ] },
  ],
  doctor: [
    { title: "My work", routes: [
      r("ask", "ask", "Ask", "dashboard.view", chatSpark),
      r("dashboard", "doctor-dashboard", "My Dashboard", "dashboard.view", "grid", { only: ["doctor"] }), r("appointments", "appointments", "My Appointments", "appointments.view", clipboardList), r("calendar", "calendar", "My Calendar", "appointments.view", calendarDays),
      r("patients", "patients", "My Patients", "patients.view", "users"), r("patients/profile", "patient-profile", "Patient profile", "patients.view"), r("tasks", "clinical-tasks", "Clinical Tasks", "tasks.view", listChecks),
    ] },
    { title: "My account", routes: [r("availability", "my-availability", "Availability", "doctors.manage_schedule", "clock"), r("profile", "my-doctor-profile", "My Profile", "doctors.view", "user", { own: true })] },
  ],
  reception: [
    { title: "Front desk", routes: [
      r("ask", "ask", "Ask", "dashboard.view", chatSpark),
      r("dashboard", "reception-dashboard", "Dashboard", "dashboard.view", "grid", { only: ["receptionist"] }), r("appointments", "appointments", "Appointments", "appointments.view", clipboardList), r("calendar", "calendar", "Calendar", "appointments.view", calendarDays),
      r("patients", "patients", "Patients", "patients.view", "users"), r("patients/profile", "patient-profile", "Patient profile", "patients.view"), r("availability", "doctor-availability", "Doctor Availability", "doctors.view", stethoscope),
    ] },
    { title: "Messages", routes: [r("ai-receptionist", "receptionist", "AI Receptionist", "ai.view", "spark"), r("conversations", "conversations", "Conversations", "conversations.view", chats, { count: "handoffs" }), own()] },
  ],
  pharmacy: [
    { title: "Pharmacy", routes: [
      r("ask", "ask", "Ask", "dashboard.view", chatSpark),
      r("dashboard", "pharmacy-dashboard", "Dashboard", "dashboard.view", "grid", { only: ["pharmacist"] }), r("medicines", "products", "Medicine Inventory", "inventory.view", pill, { count: "stock", short: "Medicines" }), r("batches", "batches", "Batches & Expiry", "inventory.view", "calendar"), r("movements", "movements", "Stock Movements", "inventory.view", history),
    ] },
    { title: "Buying", routes: [r("suppliers", "suppliers", "Suppliers", "inventory.view", truck), r("purchase-orders", "purchase-orders", "Purchase Orders", "inventory.view", clipboardCheck), r("reports", "stock-reports", "Reports", "inventory.view", "chart"), own()] },
  ],
  finance: [
    { title: "Finance", routes: [
      r("ask", "ask", "Ask", "dashboard.view", chatSpark),
      r("dashboard", "finance-dashboard", "Dashboard", "dashboard.view", "grid", { only: ["accountant"] }), r("invoices", "invoices", "Invoices", "billing.view", invoice), r("payments", "payments", "Payments", "billing.view", wallet),
      own(), r("refunds", "refunds", "Refunds", "billing.view", "undo", { count: "refunds" }), r("outstanding", "outstanding", "Outstanding Payments", "billing.view", "alert-circle", { short: "Outstanding" }), r("reports", "finance-reports", "Financial Reports", "reports.finance", "chart"),
    ] },
  ],
  nurse: [
    { title: "My patients", routes: [
      r("ask", "ask", "Ask", "dashboard.view", chatSpark),
      r("dashboard", "nurse-dashboard", "Dashboard", "dashboard.view", "grid", { only: ["nurse"] }), r("patients", "patients", "Assigned Patients", "patients.view", "users"), r("patients/profile", "patient-profile", "Patient profile", "patients.view"),
      own(), r("check-in", "check-in", "Patient Check-in", "patients.check_in", userCheck), r("vitals", "vitals", "Vitals", "patients.record_vitals", heartPulse), r("tasks", "clinical-tasks", "Clinical Tasks", "tasks.view", listChecks), r("follow-ups", "follow-ups", "Follow-ups", "tasks.view", calendarPlus),
    ] },
  ],
  inventory: [
    { title: "Store", routes: [
      r("ask", "ask", "Ask", "dashboard.view", chatSpark),
      r("dashboard", "store-dashboard", "Dashboard", "dashboard.view", "grid", { only: ["store_manager"] }), r("stock", "stock-levels", "Inventory", "inventory.view", "box", { count: "requests" }), r("products", "products", "Products", "inventory.view", "tag", { count: "stock" }), r("movements", "movements", "Stock Movements", "inventory.view", history),
    ] },
    { title: "Buying", routes: [r("suppliers", "suppliers", "Suppliers", "inventory.view", truck), r("purchase-orders", "purchase-orders", "Purchase Orders", "inventory.view", clipboardCheck), r("reports", "stock-reports", "Reports", "inventory.view", "chart"), own()] },
  ],
  patient: [
    { title: "My care", routes: [
      r("ask", "ask", "Ask", "portal.view", chatSpark),
      r("dashboard", "portal-dashboard", "My Dashboard", "portal.view", "home"), r("book", "portal-book", "Book Appointment", "portal.book", calendarPlus), r("appointments", "portal-appointments", "My Appointments", "portal.view", calendarDays),
      r("documents", "portal-documents", "My Documents", "portal.view", "doc"), r("bills", "portal-bills", "My Bills", "portal.view", "rupee"), r("messages", "portal-messages", "Messages", "portal.view", "chat"), r("profile", "portal-profile", "My Profile", "portal.view", "user", { own: true }),
    ] },
  ],
};

export const routesOf = (area: Area) => AREAS[area].flatMap((g) => g.routes);
export const findRoute = (area: Area, path: string) => routesOf(area).find((x) => x.path === path);
export const areaOf = (pathname: string) => pathname.split("/").filter(Boolean)[0] as Area | undefined;

/** Whether this person may open a screen. */
export const mayOpen = (route: Route, base: BaseRole, can: (p: Permission) => boolean) => (route.own || can(route.permission)) && (!route.only || route.only.includes(base));

/** What to open where an area has no such screen: a pharmacist has a medicine list, not the whole store. */
const INSTEAD: Partial<Record<ScreenId, ScreenId>> = { stock: "products", billing: "invoices", "doctor-profile": "my-doctor-profile" };

export function pathFor(area: Area, link: ScreenLink) {
  // Settings live under one screen, with the section in the address.
  const section = link.screen === "settings" ? link.params?.section : undefined;
  const route = section ? findRoute(area, `settings/${section}`) : routesOf(area).find((x) => x.screen === link.screen) ?? routesOf(area).find((x) => x.screen === INSTEAD[link.screen]);
  if (!route) return undefined;
  const query = new URLSearchParams(Object.entries(link.params ?? {}).filter(([k]) => k !== "section")).toString();
  return `/${area}/${route.path}${query ? `?${query}` : ""}`;
}
